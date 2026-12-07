# Credit List

Double-click **Start Credit List.cmd**, then use http://localhost:3000. Keep the server window open while using the page. Node.js 22.13 or later is required (already available on this computer).

Add a customer, add their bills, and record payments with a date and payment mode. Multiple bills and payments belong to each customer. The remaining balance is all bills minus all payments; excess payments appear as credit. Amounts use INR and are stored in integer paise to avoid rounding errors. Bill numbers must be unique within each customer. Customer profiles can be edited.

All records are saved locally in `data/customers.sqlite`. The server binds only to this computer. No cloud account or internet connection is required. Export records downloads a JSON copy of all records. For a full restorable database backup, stop the server and copy the entire `data` folder to a safe location. Restore by stopping the server and replacing the data folder with that backup.

Run `npm start` to start from a terminal, or `npm test` for the isolated database/API checks. Financial entries are append-only in this first version; check their details before saving.

