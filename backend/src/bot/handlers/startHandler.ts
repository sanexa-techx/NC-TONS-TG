import { Telegraf, Markup } from 'telegraf';
import { prisma } from '../../db/db.js';
import { ENV } from '../../config/env.js';
import { TON_EMOJI_TAG, NC_EMOJI_TAG } from '../notifications.js';
import { checkUserMembership } from '../../services/membership.js';

export function registerStartHandler(bot: Telegraf) {
  bot.start(async (ctx) => {
    try {
      const from = ctx.from;
      if (!from) return;

      const userId = BigInt(from.id);
      const firstName = from.first_name || 'Miner';
      const username = from.username || null;
      const isPremium = Boolean((from as any).is_premium);

      // Check mandatory membership
      const { allJoined, channels } = await checkUserMembership(from.id);

      if (!allJoined) {
        const unjoined = channels.filter((c) => !c.isMember);
        const keyboard: any[][] = unjoined.map((c) => [
          Markup.button.url(`Join ${c.title} 🔗`, c.inviteLink),
        ]);

        keyboard.push([Markup.button.callback("I Have Joined All ✅", "check_bot_membership")]);

        return ctx.reply(
          `👋 <b>Welcome, ${firstName}!</b>\n\n` +
          `To use <b>NC TONs</b> and launch the Mini App, you must first join our official channels and community group:\n\n` +
          unjoined.map((c) => `• <b>${c.title}</b>`).join("\n") +
          `\n\n<i>Click the buttons below to join, then tap "I Have Joined All".</i>`,
          {
            parse_mode: "HTML",
            ...Markup.inlineKeyboard(keyboard),
          }
        );
      }

      // Extract referral ID from deep link (e.g. /start ref_123456789)
      const rawText = ctx.message && 'text' in ctx.message ? ctx.message.text : '';
      const textPayload = rawText.split(' ')[1];
      const startPayload = ctx.payload || textPayload;

      let referrerId: bigint | null = null;
      if (startPayload && startPayload.startsWith('ref_')) {
        const refStr = startPayload.replace('ref_', '').trim();
        if (/^\d+$/.test(refStr) && refStr !== from.id.toString()) {
          referrerId = BigInt(refStr);
        }
      }

      // Check if user already exists
      let user = await prisma.user.findUnique({
        where: { id: userId },
      });

      if (!user) {
        // 2. Determine referral bonus rates (Higher for TG Premium)
        const bonusNc = isPremium ? 2500 : 1000;
        const bonusTon = isPremium ? 0.000200 : 0.000080;

        // Starter welcome gift for the new user
        const starterNc = isPremium ? 2000 : 1000;

        let hasClash = false;
        if (referrerId) {
          try {
            const clashCheck: any = await (prisma as any).$queryRawUnsafe(
              `SELECT 1 FROM user_devices d1
               JOIN user_devices d2 ON (d1.device_hash = d2.device_hash OR d1.ip_address = d2.ip_address)
               WHERE d1.user_id = $1 AND d2.user_id = $2`,
              referrerId.toString(),
              userId.toString()
            );
            if (Array.isArray(clashCheck) && clashCheck.length > 0) {
              hasClash = true;
            }
          } catch (e) {
            console.warn('[Anti-Fraud] startHandler clash check:', e);
          }
        }

        if (hasClash) {
          user = await (prisma.user as any).create({
            data: {
              id: userId,
              first_name: firstName,
              username: username,
              referred_by: referrerId,
              ton_balance: 0,
              nc_balance: BigInt(500),
              risk_score: 75,
              power_percentage: 100,
              power_capacity_hours: 8,
              ton_hashrate_per_sec: 0.00000020,
            },
          });

          await (prisma as any).$executeRawUnsafe(
            `INSERT INTO security_audit_logs (user_id, event_type, severity, details)
             VALUES ($1, 'REFERRAL_CLASH_ON_START', 'HIGH', $2)`,
            userId.toString(),
            JSON.stringify({ referrerId: referrerId ? referrerId.toString() : null })
          ).catch(() => {});
        } else {
          user = await (prisma.user as any).create({
            data: {
              id: userId,
              first_name: firstName,
              username: username,
              referred_by: referrerId,
              ton_balance: 0,
              nc_balance: BigInt(starterNc),
              power_percentage: 100,
              power_capacity_hours: 8,
              ton_hashrate_per_sec: 0.00000020,
            },
          });
        }

        // 3. If valid referrer and no fraud clash, credit their pending stash & log referral entry
        if (referrerId && !hasClash) {
          try {
            const referrerExists = await prisma.user.findUnique({
              where: { id: referrerId },
            });

            if (referrerExists) {
              await (prisma as any).referral.create({
                data: {
                  referrer_id: referrerId,
                  referee_id: userId,
                  is_premium: isPremium,
                  bonus_nc: bonusNc,
                  bonus_ton: bonusTon,
                },
              });

              await (prisma.user as any).update({
                where: { id: referrerId },
                data: {
                  referral_count: { increment: 1 },
                  unclaimed_referral_nc: { increment: BigInt(bonusNc) },
                  unclaimed_referral_ton: { increment: bonusTon },
                  total_referral_nc: { increment: BigInt(bonusNc) },
                  total_referral_ton: { increment: bonusTon },
                },
              });

              // Notify referrer via bot DM
              await bot.telegram
                .sendMessage(
                  referrerId.toString(),
                  `👥 <b>New Friend Joined!</b>\n\n` +
                    `Your friend <b>${firstName}</b> just joined NC TONs.\n` +
                    `🎁 Bonus pending: <b>+${bonusNc.toLocaleString()} NC</b> and <b>+${bonusTon.toFixed(6)} TON</b>!`,
                  { parse_mode: 'HTML' }
                )
                .catch(() => {}); // Prevent crash if user blocked bot
            }
          } catch (refErr) {
            console.warn('Could not record referral bonus:', refErr);
          }
        }
      }

      const welcomeText =
        `⚡ <b>Welcome to NC TONs, ${firstName}!</b>\n\n` +
        `⛏️ <b>Dual-Currency Mining Rig:</b>\n` +
        `• Passively mine real ${TON_EMOJI_TAG} <b>TON Coin</b>!\n` +
        `• Earn ${NC_EMOJI_TAG} <b>NC Coins</b> to fuel your battery and power upgrades.\n` +
        `• Play the <b>Arcade Hub Mini-Games</b> (Memory Matrix, 2048 & Cyber Car Race) for instant token bounties.\n` +
        `• Complete community missions and withdraw TON directly to your wallet!\n\n` +
        `Tap the button below to launch the mining console:`;

      await ctx.reply(welcomeText, {
        parse_mode: 'HTML',
        reply_markup: {
          inline_keyboard: [
            [
              {
                text: '🚀 Launch NC TONs Mining Rig',
                web_app: { url: ENV.WEBAPP_URL },
              },
            ],
            [
              {
                text: '📢 Official Channel',
                url: 'https://t.me/deimminingofficial',
              },
            ],
          ],
        },
      });
    } catch (err) {
      console.error('Error handling /start command:', err);
      await ctx.reply('Welcome to NC TONs! Tap below to start mining:', {
        reply_markup: {
          inline_keyboard: [
            [
              {
                text: '🚀 Launch Mining Rig',
                web_app: { url: ENV.WEBAPP_URL },
              },
            ],
          ],
        },
      });
    }
  });

  bot.action('check_bot_membership', async (ctx) => {
    const from = ctx.from;
    if (!from) return;
    const userId = from.id;
    const { allJoined } = await checkUserMembership(userId);

    if (!allJoined) {
      return ctx.answerCbQuery('⚠️ You have not joined all channels yet! Please join all links.', {
        show_alert: true,
      });
    }

    await ctx.answerCbQuery('✅ Membership verified!');
    await ctx.editMessageText(
      `⚡ <b>Membership verified! Welcome to NC TONs!</b>\n\nYou can now launch the Mini App and start mining.`,
      {
        parse_mode: 'HTML',
        ...Markup.inlineKeyboard([
          [Markup.button.webApp('Launch NC TONs 🚀', process.env.WEBAPP_URL || ENV.WEBAPP_URL)],
        ]),
      }
    );
  });
}

