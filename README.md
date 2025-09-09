# Telegram Contacts JSON → Google Contacts CSV Converter

This Node.js script converts a **Telegram contacts export (JSON)** into a **Google Contacts import-ready CSV**.

---

## ✨ Features
- Reads your `contacts.json` (exported from Telegram Desktop).
- Extracts **first name, last name, and phone numbers**.
- Normalizes phone numbers into **E.164 international format**:
  - `+98 921 717 2981` → `+989217172981`
  - `00989185277740` → `+989185277740`
  - `09380940648` → `+989380940648`
- Outputs `contacts.csv` which can be directly imported into **Google Contacts**.

---

## 📂 File Structure


json-to-csv-convertor/
│
├── contacts.json # Input (Telegram export)
├── convert.js # Conversion script
└── README.md # This documentation



---

## ⚙️ Requirements
- [Node.js](https://nodejs.org/) (v14 or higher recommended)

Check your Node.js version:
```bash
node -v


How to Use

Place your Telegram export file (contacts.json) in the project folder.
Example of the file structure inside contacts.json:

{
  "about": "...",
  "contacts": {
    "about": "...",
    "list": [
      {
        "first_name": "John",
        "last_name": "Doe",
        "phone_number": "+98 921 717 2981"
      }
    ]
  }
}

Run the script:

node convert.js
