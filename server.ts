import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import path from "path";
import ExcelJS from "exceljs";
import nodemailer from "nodemailer";
import cron from "node-cron";

const db = new Database("queue.db");

// Initialize DB
db.exec(`
  CREATE TABLE IF NOT EXISTS queue (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    number TEXT NOT NULL,
    process_type TEXT NOT NULL,
    status TEXT DEFAULT 'waiting', -- waiting, calling, completed
    window_number INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    called_at DATETIME,
    completed_at DATETIME
  );
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT
  );
  CREATE TABLE IF NOT EXISTS admins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    window_number INTEGER NOT NULL
  );
  INSERT OR IGNORE INTO settings (key, value) VALUES ('kiosk_closed', 'false');
  INSERT OR IGNORE INTO settings (key, value) VALUES ('kiosk_ui_locked', 'false');
  
  -- Seed default admins
  INSERT OR IGNORE INTO admins (username, password, window_number) VALUES ('admin1', 'lspu123', 1);
  INSERT OR IGNORE INTO admins (username, password, window_number) VALUES ('admin2', 'lspu123', 2);
  INSERT OR IGNORE INTO admins (username, password, window_number) VALUES ('admin3', 'lspu123', 3);
`);

// Migration: Add window_number if it doesn't exist (for existing databases)
try {
  db.prepare("ALTER TABLE queue ADD COLUMN window_number INTEGER").run();
} catch (e: any) {}

try {
  db.prepare("ALTER TABLE queue ADD COLUMN completed_at DATETIME").run();
} catch (e: any) {}

async function sendDailyReport() {
  console.log("Generating daily report...");
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const dateStr = yesterday.toISOString().split('T')[0];

  const transactions = db.prepare(`
    SELECT number, process_type, window_number, created_at, called_at, completed_at 
    FROM queue 
    WHERE date(completed_at) = date('now', '-1 day') 
    AND status = 'completed'
  `).all() as any[];

  if (transactions.length === 0) {
    console.log("No transactions to report for yesterday.");
    return;
  }

  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Transactions');

  worksheet.columns = [
    { header: 'Queue Number', key: 'number', width: 15 },
    { header: 'Process Type', key: 'process_type', width: 20 },
    { header: 'Window', key: 'window_number', width: 10 },
    { header: 'Created At', key: 'created_at', width: 25 },
    { header: 'Called At', key: 'called_at', width: 25 },
    { header: 'Completed At', key: 'completed_at', width: 25 },
  ];

  transactions.forEach(t => worksheet.addRow(t));

  const buffer = await workbook.xlsx.writeBuffer();

  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.GMAIL_USER,
      pass: process.env.GMAIL_PASS,
    },
  });

  try {
    await transporter.sendMail({
      from: process.env.GMAIL_USER,
      to: process.env.REPORT_RECEIVER,
      subject: `LSPU Queue Daily Report - ${dateStr}`,
      text: `Attached is the daily transaction summary for ${dateStr}.`,
      attachments: [
        {
          filename: `LSPU_Report_${dateStr}.xlsx`,
          content: Buffer.from(buffer),
        },
      ],
    });
    console.log("Daily report sent successfully.");
  } catch (error) {
    console.error("Failed to send daily report:", error);
  }
}

// Schedule report at midnight
cron.schedule('0 0 * * *', () => {
  sendDailyReport();
});

async function startServer() {
  const app = express();
  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    cors: {
      origin: "*",
    },
  });

  app.use(express.json());

  // Auth Routes
  app.post("/api/auth/signup", (req, res) => {
    const { username, password, windowNumber } = req.body;
    
    if (!username || !password || !windowNumber) {
      return res.status(400).json({ error: "All fields are required" });
    }

    try {
      const info = db.prepare("INSERT INTO admins (username, password, window_number) VALUES (?, ?, ?)").run(username, password, windowNumber);
      res.json({ 
        success: true, 
        admin: { 
          id: info.lastInsertRowid, 
          username, 
          window_number: windowNumber 
        } 
      });
    } catch (e: any) {
      if (e.message.includes("UNIQUE constraint failed")) {
        res.status(400).json({ error: "Username already exists" });
      } else {
        res.status(500).json({ error: "Failed to create account" });
      }
    }
  });

  app.post("/api/auth/login", (req, res) => {
    const { username, password } = req.body;
    const admin = db.prepare("SELECT * FROM admins WHERE username = ? AND password = ?").get(username, password) as any;
    
    if (admin) {
      res.json({ 
        success: true, 
        admin: { 
          id: admin.id, 
          username: admin.username, 
          window_number: admin.window_number 
        } 
      });
    } else {
      res.status(401).json({ error: "Invalid username or password" });
    }
  });

  // API Routes
  app.get("/api/queue/status", (req, res) => {
    const waiting = db.prepare("SELECT * FROM queue WHERE status = 'waiting' ORDER BY created_at ASC").all();
    const calling = db.prepare("SELECT * FROM queue WHERE status = 'calling' ORDER BY called_at DESC LIMIT 5").all();
    const closedSetting = db.prepare("SELECT value FROM settings WHERE key = 'kiosk_closed'").get() as { value: string } | undefined;
    const uiLockedSetting = db.prepare("SELECT value FROM settings WHERE key = 'kiosk_ui_locked'").get() as { value: string } | undefined;
    res.json({ 
      waiting, 
      calling, 
      isClosed: closedSetting?.value === 'true',
      isUiLocked: uiLockedSetting?.value === 'true'
    });
  });

  app.post("/api/queue/join", (req, res) => {
    const closedSetting = db.prepare("SELECT value FROM settings WHERE key = 'kiosk_closed'").get() as { value: string } | undefined;
    if (closedSetting?.value === 'true') {
      return res.status(403).json({ error: "Kiosk is currently closed" });
    }

    const { processType } = req.body;
    if (!processType) return res.status(400).json({ error: "Process type required" });

    // Generate number based on process type (e.g., E-001, T-001)
    const prefix = processType.charAt(0).toUpperCase();
    const lastEntry = db.prepare("SELECT number FROM queue WHERE process_type = ? ORDER BY id DESC LIMIT 1").get(processType) as { number: string } | undefined;
    
    let nextNum = 1;
    if (lastEntry) {
      const match = lastEntry.number.match(/\d+/);
      if (match) nextNum = parseInt(match[0]) + 1;
    }
    
    const number = `${prefix}-${nextNum.toString().padStart(3, '0')}`;
    
    const info = db.prepare("INSERT INTO queue (number, process_type) VALUES (?, ?)").run(number, processType);
    const newItem = { id: info.lastInsertRowid, number, process_type: processType, status: 'waiting' };
    
    io.emit("queue:updated");
    res.json(newItem);
  });

  app.post("/api/queue/call-next", (req, res) => {
    const { windowNumber } = req.body;
    if (!windowNumber) return res.status(400).json({ error: "Window number required" });

    // Check if this window already has an active call
    const activeCall = db.prepare("SELECT * FROM queue WHERE status = 'calling' AND window_number = ?").get(windowNumber);
    if (activeCall) {
      return res.status(400).json({ error: "Please complete your current transaction before calling the next student." });
    }

    const next = db.prepare("SELECT * FROM queue WHERE status = 'waiting' ORDER BY created_at ASC LIMIT 1").get() as any;
    if (!next) return res.status(404).json({ error: "No one in queue" });

    db.prepare("UPDATE queue SET status = 'calling', called_at = CURRENT_TIMESTAMP, window_number = ? WHERE id = ?").run(windowNumber, next.id);
    
    io.emit("queue:called", { ...next, status: 'calling', window_number: windowNumber });
    io.emit("queue:updated");
    res.json({ success: true, item: next });
  });

  app.post("/api/queue/complete", (req, res) => {
    const { id, windowNumber } = req.body;
    
    // Safety check: ensure the item belongs to this window
    const item = db.prepare("SELECT window_number FROM queue WHERE id = ?").get(id) as { window_number: number } | undefined;
    
    if (!item) {
      return res.status(404).json({ error: "Transaction not found" });
    }
    
    if (item.window_number !== windowNumber) {
      return res.status(403).json({ error: "You can only complete transactions assigned to your window" });
    }

    db.prepare("UPDATE queue SET status = 'completed', completed_at = CURRENT_TIMESTAMP WHERE id = ?").run(id);
    io.emit("queue:updated");
    res.json({ success: true });
  });

  app.post("/api/admin/toggle-closed", (req, res) => {
    const { closed } = req.body;
    db.prepare("UPDATE settings SET value = ? WHERE key = 'kiosk_closed'").run(closed.toString());
    io.emit("queue:updated");
    res.json({ success: true, isClosed: closed });
  });

  app.post("/api/admin/toggle-ui-lock", (req, res) => {
    const { locked } = req.body;
    db.prepare("UPDATE settings SET value = ? WHERE key = 'kiosk_ui_locked'").run(locked.toString());
    io.emit("queue:updated");
    res.json({ success: true, isUiLocked: locked });
  });

  app.get("/api/admin/reports", (req, res) => {
    const dates = db.prepare(`
      SELECT DISTINCT date(completed_at) as report_date 
      FROM queue 
      WHERE status = 'completed' AND completed_at IS NOT NULL
      ORDER BY report_date DESC
    `).all();
    res.json(dates);
  });

  app.get("/api/admin/reports/download", async (req, res) => {
    const { date } = req.query;
    if (!date) return res.status(400).json({ error: "Date required" });

    const transactions = db.prepare(`
      SELECT number, process_type, window_number, created_at, called_at, completed_at 
      FROM queue 
      WHERE date(completed_at) = ? 
      AND status = 'completed'
    `).all(date as string) as any[];

    if (transactions.length === 0) {
      return res.status(404).json({ error: "No transactions found for this date" });
    }

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Transactions');

    worksheet.columns = [
      { header: 'Queue Number', key: 'number', width: 15 },
      { header: 'Process Type', key: 'process_type', width: 20 },
      { header: 'Window', key: 'window_number', width: 10 },
      { header: 'Created At', key: 'created_at', width: 25 },
      { header: 'Called At', key: 'called_at', width: 25 },
      { header: 'Completed At', key: 'completed_at', width: 25 },
    ];

    transactions.forEach(t => worksheet.addRow(t));

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=LSPU_Report_${date}.xlsx`);

    await workbook.xlsx.write(res);
  });

  // Vite middleware
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(process.cwd(), "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(process.cwd(), "dist/index.html"));
    });
  }

  const PORT = 3000;
  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
