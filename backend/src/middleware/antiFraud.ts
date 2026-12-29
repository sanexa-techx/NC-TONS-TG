// backend/src/middleware/antiFraud.ts
import { Request, Response, NextFunction } from "express";
import { pool } from "../db/db.js";
import { isAdmin } from "../config/env.js";

const BOT_UA_RE =
  /python-requests|curl\/|wget\/|axios\/|node-fetch|go-http-client|headlesschrome|playwright|puppeteer|selenium|phantomjs|scrapy|httpclient/i;
const EMULATOR_GPU_RE =
  /swiftshader|llvmpipe|mesa offscreen|basic render driver|bluestacks|nox|ldplayer|genymotion|android sdk built for x86|goldfish|ranchu|vmware|qemu|vbox/i;

let installIdSchemaEnsured = false;

async function ensureInstallIdColumn(client: any) {
  if (installIdSchemaEnsured) return;
  try {
    await client.query("ALTER TABLE user_devices ADD COLUMN IF NOT EXISTS install_id VARCHAR(64) DEFAULT NULL");
    await client.query("CREATE INDEX IF NOT EXISTS idx_user_devices_install ON user_devices(install_id)");
    // One-time cleanup: clear false-positive is_emulator/risk_score caused by legacy Navigator.prototype.webdriver check
    await client.query(
      `UPDATE user_devices
       SET is_emulator = FALSE
       WHERE is_emulator = TRUE
         AND COALESCE(user_agent, '') !~* '(python-requests|curl/|wget/|axios/|node-fetch|go-http-client|headlesschrome|playwright|puppeteer|selenium|phantomjs|scrapy|httpclient)'
         AND COALESCE(webgl_renderer, '') !~* '(swiftshader|llvmpipe|mesa offscreen|basic render driver|bluestacks|nox|ldplayer|genymotion|android sdk built for x86|goldfish|ranchu|vmware|qemu|vbox)'`
    );
    await client.query(
      `UPDATE users u
       SET risk_score = 0
       WHERE u.risk_score = 60
         AND NOT COALESCE(u.is_banned, FALSE)
         AND NOT EXISTS (SELECT 1 FROM user_devices ud WHERE ud.user_id = u.id AND COALESCE(ud.is_emulator, FALSE))`
    );
    installIdSchemaEnsured = true;
  } catch (err: any) {
    console.warn("[Anti-Fraud] install_id schema note:", err?.message);
  }
}

export async function antiFraudCheck(req: Request, res: Response, next: NextFunction) {
  let rawUserId =
    req.body?.userId ||
    req.query?.userId ||
    req.telegramUser?.id ||
    req.headers["x-telegram-user-id"] ||
    req.headers["x-dev-telegram-id"];

  if (!rawUserId) {
    const authHeader = req.headers.authorization;
    let initData = '';
    if (authHeader && authHeader.startsWith('tma ')) {
      initData = authHeader.substring(4);
    } else if (req.body && req.body.initData) {
      initData = req.body.initData;
    }
    if (initData) {
      try {
        const urlParams = new URLSearchParams(initData);
        const userStr = urlParams.get('user');
        if (userStr) {
          const parsed = JSON.parse(userStr);
          if (parsed && parsed.id) {
            rawUserId = parsed.id;
          }
        }
      } catch {}
    }
  }

  const rawDeviceHash = String(req.headers["x-device-hash"] || "").trim().slice(0, 64);
  const installId = String(req.headers["x-install-id"] || "").trim().slice(0, 64);
  const isAutomationHeader = req.headers["x-is-automation"] === "true";
  const webglRenderer = String(req.headers["x-webgl-renderer"] || "Unknown").slice(0, 200);
  const canvasHash = String(req.headers["x-canvas-hash"] || "Unknown").slice(0, 64);
  const userAgent = String(req.headers["user-agent"] || "").slice(0, 300);

  const rawIp = (req.headers["x-forwarded-for"] as string) || req.socket.remoteAddress || "0.0.0.0";
  const ipAddress = rawIp.split(",")[0].trim().slice(0, 64);

  if (!rawUserId) return next();
  const userId = rawUserId.toString();

  // Admins are never auto-suspended or blocked by anti-fraud.
  if (isAdmin(userId)) {
    try {
      await pool.query(
        "UPDATE users SET is_banned = FALSE, ban_reason = NULL WHERE id = $1 AND is_banned = TRUE",
        [userId]
      );
    } catch {}
    return next();
  }

  const client = await pool.connect();
  try {
    await ensureInstallIdColumn(client);

    // 1. Check if user is already banned
    const userRes = await client.query(
      "SELECT is_banned, ban_reason, risk_score, referred_by FROM users WHERE id = $1",
      [userId]
    );

    if (userRes.rows.length === 0) {
      client.release();
      return next();
    }

    const user = userRes.rows[0];
    if (user.is_banned) {
      client.release();
      return res.status(403).json({
        error: "Account Suspended",
        reason: user.ban_reason || "Violation of Fair-Play Security Policy",
      });
    }

    let calculatedRisk = 0;

    // 2. Evaluate Automation / Bot / Emulator / Script Traits
    const isBotUa = BOT_UA_RE.test(userAgent);
    const isEmulatorGpu = EMULATOR_GPU_RE.test(webglRenderer);
    const missingFingerprintOnMutation = req.method !== "GET" && !rawDeviceHash && !installId;
    const isBotOrEmu = isAutomationHeader || isBotUa || isEmulatorGpu;

    if (isAutomationHeader || isBotUa || isEmulatorGpu) {
      calculatedRisk += 60;
      await logSecurityEvent(client, userId, "AUTOMATION_FLAG", "CRITICAL", {
        ipAddress,
        isAutomationHeader,
        isBotUa,
        isEmulatorGpu,
        webglRenderer: webglRenderer.slice(0, 80),
        userAgent: userAgent.slice(0, 120),
      });
    } else if (missingFingerprintOnMutation) {
      calculatedRisk += 35;
      await logSecurityEvent(client, userId, "MISSING_DEVICE_FINGERPRINT", "HIGH", {
        ipAddress,
        path: req.path,
        userAgent: userAgent.slice(0, 120),
      });
    }

    // 3. Always record device/IP footprint (even if X-Device-Hash is omitted by bots/scripts)
    const effectiveDeviceHash = rawDeviceHash || `nohash:${ipAddress}`.slice(0, 64);
    const isRealDeviceHash = Boolean(rawDeviceHash && !rawDeviceHash.startsWith("nohash:"));

    await client.query(
      `INSERT INTO user_devices (user_id, device_hash, install_id, canvas_hash, webgl_renderer, user_agent, ip_address, is_emulator, last_seen)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
       ON CONFLICT (user_id, device_hash)
       DO UPDATE SET
         last_seen = NOW(),
         ip_address = EXCLUDED.ip_address,
         install_id = COALESCE(EXCLUDED.install_id, user_devices.install_id),
         is_emulator = EXCLUDED.is_emulator`,
      [
        userId,
        effectiveDeviceHash,
        installId || null,
        canvasHash,
        webglRenderer,
        userAgent,
        ipAddress,
        isBotOrEmu,
      ]
    );

    // 4. Device Cluster Evaluation (same hardware hash OR same persistent WebView install_id)
    let accountsOnDevice = 1;
    if (isRealDeviceHash || installId) {
      const clusterRes = await client.query(
        `SELECT COUNT(DISTINCT user_id)::INT as count
         FROM user_devices
         WHERE ($1::TEXT IS NOT NULL AND device_hash = $1)
            OR ($2::TEXT IS NOT NULL AND install_id = $2)`,
        [isRealDeviceHash ? effectiveDeviceHash : null, installId || null]
      );
      accountsOnDevice = Number(clusterRes.rows[0]?.count || 1);

      if (accountsOnDevice > 1) {
        calculatedRisk += (accountsOnDevice - 1) * 25;
      }
    }

    // 5. Referral Self-Farming Check (device_hash, install_id, or IP match against referrer)
    if (user.referred_by) {
      const referrerDevice = await client.query(
        "SELECT device_hash, install_id, ip_address FROM user_devices WHERE user_id = $1",
        [user.referred_by.toString()]
      );

      const match = referrerDevice.rows.some(
        (r: any) =>
          (isRealDeviceHash && r.device_hash === effectiveDeviceHash) ||
          (installId && r.install_id && r.install_id === installId) ||
          (ipAddress && r.ip_address && r.ip_address === ipAddress)
      );

      if (match) {
        calculatedRisk += 50;
        await logSecurityEvent(client, userId, "REFERRAL_SELF_FARM", "HIGH", {
          referrerId: user.referred_by.toString(),
          clashDevice: isRealDeviceHash ? effectiveDeviceHash : null,
          clashInstallId: installId || null,
          clashIp: ipAddress,
        });
      }
    }

    // Multi-account cluster detection: flag for manual Admin Panel review only (never auto-ban)
    if (accountsOnDevice >= 4) {
      calculatedRisk = 100;
      await logSecurityEvent(client, userId, "MULTI_ACCOUNT_CLUSTER", "HIGH", {
        deviceHash: effectiveDeviceHash.slice(0, 16),
        installId: installId || null,
        accountsOnDevice,
        ipAddress,
      });
    }

    // 6. Always update user risk score and last_ip_address
    await client.query(
      `UPDATE users
       SET risk_score = LEAST(100, GREATEST(COALESCE(risk_score, 0), $1)),
           primary_device_hash = COALESCE(primary_device_hash, $2),
           last_ip_address = $3
       WHERE id = $4`,
      [calculatedRisk, isRealDeviceHash ? effectiveDeviceHash : null, ipAddress, userId]
    );

    client.release();
    next();
  } catch (err) {
    client.release();
    console.error("Anti-fraud middleware error:", err);
    next();
  }
}

export async function logSecurityEvent(
  client: any,
  userId: number | string | bigint,
  type: string,
  severity: string,
  details: any
) {
  try {
    await client.query(
      "INSERT INTO security_audit_logs (user_id, event_type, severity, details) VALUES ($1, $2, $3, $4)",
      [userId.toString(), type, severity, JSON.stringify(details)]
    );
  } catch (err: any) {
    console.warn("[Security Log error]:", err.message);
  }
}

export default antiFraudCheck;
