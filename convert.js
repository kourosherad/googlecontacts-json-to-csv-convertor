/**
 * convert.js
 *
 * Converts a Telegram-exported contacts JSON (contacts.json) into a CSV
 * suitable for import to Google Contacts.  This file includes detailed
 * comments for every line explaining what it does.
 */

/* --- Load required Node.js modules --- */

// Load the built-in 'fs' module which provides filesystem operations
// like reading and writing files. We need this to read contacts.json
// and to write contacts.csv to disk.
const fs = require("fs");

// Load the built-in 'path' module which helps build cross-platform file paths.
// Using path.join/__dirname keeps the script working on Windows/macOS/Linux.
const path = require("path");


/* --- File path configuration --- */

// Create a path to the input JSON file in the same directory as this script.
// __dirname is the folder where this script is located.
const inputFile = path.join(__dirname, "contacts.json");

// Create a path for the output CSV file that we will write.
const outputFile = path.join(__dirname, "contacts.csv");


/* --- Read + parse JSON safely --- */

let rawJson; // variable to hold the raw JSON string read from disk
try {
  // Read the whole contacts.json file synchronously as UTF-8 text.
  // We use readFileSync for simplicity; it's fine for small files like contact exports.
  rawJson = fs.readFileSync(inputFile, "utf8");
} catch (err) {
  // If reading fails (file not found, permissions, etc.), log an error and exit.
  console.error("❌ Failed to read input file:", inputFile);
  console.error(err.message || err);
  process.exit(1); // exit with non-zero code to indicate failure
}

let data; // will hold the parsed JSON object
try {
  // Parse the JSON string into a JavaScript object.
  // If the JSON is invalid this will throw and be caught below.
  data = JSON.parse(rawJson);
} catch (err) {
  // If parsing fails, print a helpful message and the start of the file so user can debug.
  console.error("❌ Failed to parse JSON. Make sure contacts.json is valid JSON.");
  console.error("Parse error:", err.message || err);
  // Print the first ~500 characters to help identify BOM or malformed JSON.
  console.error("File preview:", rawJson.slice(0, 500));
  process.exit(1);
}


/* --- Locate the contacts array inside the Telegram JSON --- */

// Telegram's export structure (from your sample) stores contacts at data.contacts.list.
// But to be safe we try multiple common places and produce a helpful error if none match.

let contacts; // will store the array of contact objects

// If the root itself is an array (rare for Telegram), use that.
if (Array.isArray(data)) {
  contacts = data;
} else if (data && data.contacts && Array.isArray(data.contacts.list)) {
  // Matches your sample: { contacts: { list: [ ... ] } }
  contacts = data.contacts.list;
} else if (data && Array.isArray(data.contacts)) {
  // If the structure is { contacts: [ ... ] } (some exports differ)
  contacts = data.contacts;
} else if (data && Array.isArray(data.list)) {
  // If there's a top-level 'list' array
  contacts = data.list;
} else {
  // If none of the above matched, show keys to help user locate the array.
  console.error("❌ Could not find a contacts array in the JSON.");
  console.error("Top-level keys in your JSON:", Object.keys(data));
  console.error("If you want, paste the start of your contacts.json and I'll adapt the script.");
  process.exit(1);
}


/* --- Utility: Escape CSV values safely --- */

// CSV cells must escape double-quotes by doubling them and be wrapped in quotes.
// This helper ensures values like: John "The Man" Doe  ->  "John ""The Man"" Doe"
function escapeCsvValue(val) {
  // Convert non-string (null/undefined/number) to string safely.
  const str = (val === undefined || val === null) ? "" : String(val);
  // Replace any double quotes with two double quotes (CSV escaping rule).
  const doubled = str.replace(/"/g, '""');
  // Wrap the resulting string in double quotes and return.
  return `"${doubled}"`;
}


/* --- Utility: Normalize / format phone numbers to E.164-ish --- */

// This function attempts to normalize many common phone formats into
// an international-looking format. It is conservative: it will not invent
// country codes except for a specific local-case (Iran) where numbers
// typically start with '09' and can be converted to '+98...' if detected.
//
// NOTE: E.164 strictly requires a real country code and validated lengths.
// This routine is heuristic to make imports work for common forms from Telegram.
function formatPhone(phone) {
  // If the phone is falsy (undefined, null, empty string), return empty string.
  if (!phone) return "";

  // Step 1: Remove harmless separators often present in exports:
  // spaces, dashes, parentheses, and non-breaking spaces.
  // This leaves digits and plus/leading zeros.
  let cleaned = String(phone).replace(/[\s\u00A0\-\(\)]/g, "");

  // Step 2: Replace any leading '00' (international prefix used in many countries)
  // with '+' so 0098... => +98...
  if (cleaned.startsWith("00")) {
    cleaned = "+" + cleaned.slice(2);
  }

  // Step 3: If cleaned already starts with '+' we keep it (but remove any non-digit after plus).
  // Otherwise, try to detect local Iranian numbers (start with '09' and length 11),
  // and convert them to +98.... This is based on your earlier sample and common use.
  if (!cleaned.startsWith("+")) {
    // If it looks like an Iranian local mobile number: 09xxxxxxxxx (11 chars)
    if (/^09\d{9}$/.test(cleaned)) {
      cleaned = "+98" + cleaned.slice(1); // replace leading 0 with +98
    } else {
      // Otherwise, leave as-is (but still remove any non-digit characters below).
      // We don't guess other countries automatically to avoid wrong transformations.
    }
  }

  // Step 4: Remove any remaining characters that are not digit or plus sign.
  // This ensures we don't keep stray punctuation.
  cleaned = cleaned.replace(/[^\d+]/g, "");

  // Final small normalization: if result is '+' only or empty, return empty.
  if (cleaned === "+" || cleaned.length === 0) return "";

  // Return the cleaned phone string.
  return cleaned;
}


/* --- Build CSV rows --- */

// Define the CSV header Google Contacts expects (minimal, common fields).
// We include:
// Name             => full display name
// Given Name       => first name (helps Google assign fields)
// Phone 1 - Type   => label (Mobile/Home/Work). We set Mobile by default.
// Phone 1 - Value  => the phone number itself (normalized)
const header = [
  "Name",
  "Given Name",
  "Phone 1 - Type",
  "Phone 1 - Value"
];

// Create an array that will contain CSV rows as strings (excluding header for now).
const rows = [];

// Iterate through each contact object found in the contacts array.
for (let i = 0; i < contacts.length; i++) {
  // Access the raw contact object at index i
  const contact = contacts[i];

  // Determine the display name. Prefer first_name + last_name if available:
  // - If both missing, fall back to the phone number or 'Unknown'.
  const first = contact.first_name || "";
  const last = contact.last_name || "";
  // Trim and join first + last with a space if both present.
  const displayName = (first || last)
    ? (first + (first && last ? " " : "") + last).trim()
    : (contact.phone_number || "Unknown");

  // Format the phone number using our helper which normalizes many cases.
  const phoneValue = formatPhone(contact.phone_number);

  // Prepare CSV fields:
  // - Name: escaped displayName
  // - Given Name: escaped first name (may be empty)
  // - Phone 1 - Type: hard-coded "Mobile" (you can change to Home/Work if desired)
  // - Phone 1 - Value: escaped normalized phone
  const csvFields = [
    escapeCsvValue(displayName),
    escapeCsvValue(first),
    escapeCsvValue("Mobile"),
    escapeCsvValue(phoneValue)
  ];

  // Join fields with commas to create the final CSV row string and push to rows array.
  rows.push(csvFields.join(","));
}


/* --- Compose final CSV content and write to disk --- */

// Combine header and data rows into one CSV text. We join header with commas,
// then add each data row on its own line. We use '\n' newline which works on
// all platforms; Windows will accept it fine in Google Contacts import.
const csvContent = header.join(",") + "\n" + rows.join("\n");

try {
  // Write the CSV string to the output file, overwriting if it exists.
  fs.writeFileSync(outputFile, csvContent, "utf8");
  // Inform the user that the conversion finished successfully.
  console.log("✅ Conversion complete! File saved as", outputFile);
  console.log("Rows written:", rows.length);
} catch (err) {
  // If the write failed, print an error message.
  console.error("❌ Failed to write CSV file:", outputFile);
  console.error(err.message || err);
  process.exit(1);
}
