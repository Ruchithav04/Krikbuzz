import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { pool } from "../config/db.js";
const router = Router();

function makeToken(user) {
  return jwt.sign({ id: user.id, email: user.email, name: user.name, role: user.role },
    process.env.JWT_SECRET, { expiresIn: "7d" });
}
router.post("/signup", async (req, res) => {
  try {
    const { email, password, name } = req.body;
    if (!email || !password || !name || password.length < 8)
      return res.status(400).json({ message: "Name, valid email and password (8+ characters) required" });
    const [existing] = await pool.query("SELECT id FROM users WHERE email=?", [email.toLowerCase()]);
    if (existing.length) return res.status(409).json({ message: "Email already registered" });
    const hash = await bcrypt.hash(password, 12);
    const role = email.toLowerCase() === (process.env.ADMIN_EMAIL || "admin@example.com").toLowerCase() ? "admin" : "fan";
    const [result] = await pool.query("INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?,?)",
      [name.trim(), email.toLowerCase(), hash, role]);
    const user = { id: result.insertId, name: name.trim(), email: email.toLowerCase(), role };
    res.status(201).json({ token: makeToken(user), user });
  } catch (e) { res.status(500).json({ message: "Signup failed" }); }
});
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    const [rows] = await pool.query("SELECT * FROM users WHERE email=?", [(email || "").toLowerCase()]);
    if (!rows.length || !(await bcrypt.compare(password || "", rows[0].password_hash)))
      return res.status(401).json({ message: "Invalid email or password" });
    const { id, name, role } = rows[0];
    const user = { id, name, email: rows[0].email, role };
    res.json({ token: makeToken(user), user });
  } catch { res.status(500).json({ message: "Login failed" }); }
});
export default router;
