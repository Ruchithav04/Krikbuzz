import mysql from "mysql2/promise";
import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ca = fs.readFileSync(
  path.join(__dirname, "../certs/ca.pem")
);

export const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: 19701,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,

  ssl: {
    ca,
    rejectUnauthorized: true
  },

  waitForConnections: true,
  connectionLimit: 10,
  decimalNumbers: true
});