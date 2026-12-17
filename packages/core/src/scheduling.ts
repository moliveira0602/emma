import { DateTime } from "luxon";
import type { Db } from "./db.ts";

export interface Slot { professionalId: string; professionalName: string; startsAt: string; endsAt: string; spoken: string }

export async function availableSlots(db: Db, opts: {
  timezone: string; environment: "live" | "test"; area?: string; professionalId?: string;
  from?: string; days?: number; limit?: number; now?: DateTime;
}): Promise<Slot[]> {
  const pros = (await db.query(
    `select id, name from professionals where active and ($1::uuid is null or id=$1) and ($2::text is null or $2 = any(areas)) order by name`,
    [opts.professionalId ?? null, opts.area ?? null])).rows;
  if (!pros.length) return [];
  const duration: number = (await db.query("select duration_min from services where name=$1", [opts.area ?? ""])).rows[0]?.duration_min ?? 60;
  const hours = (await db.query("select professional_id, weekday, start_min, end_min from business_hours order by start_min")).rows;
  const now = opts.now ?? DateTime.now();
  const earliest = now.plus({ hours: 2 });
  let day = (opts.from ? DateTime.fromISO(opts.from, { zone: opts.timezone }) : now.setZone(opts.timezone)).startOf("day");
  if (!day.isValid) return [];
  const end = day.plus({ days: opts.days ?? 14 });
  const busy = (await db.query(
    `select professional_id, starts_at, ends_at from appointments where status='confirmed' and environment=$1 and ends_at > $2 and starts_at < $3
     union all select professional_id, starts_at, ends_at from calendar_blocks where ends_at > $2 and starts_at < $3`,
    [opts.environment, day.toJSDate(), end.toJSDate()])).rows;

  const out: Slot[] = [];
  const limit = opts.limit ?? 4;
  for (; day < end && out.length < limit; day = day.plus({ days: 1 })) {
    let perDay = 0;
    for (const pro of pros) {
      const own = hours.filter((h) => h.professional_id === pro.id);
      const windows = (own.length ? own : hours.filter((h) => !h.professional_id)).filter((h) => h.weekday === day.weekday);
      for (const w of windows) {
        for (let m = w.start_min; m + duration <= w.end_min; m += duration) {
          if (out.length >= limit || perDay >= 2) break;
          const start = day.set({ hour: Math.floor(m / 60), minute: m % 60 });
          const stop = start.plus({ minutes: duration });
          if (start < earliest) continue;
          // professional_id nulo num bloqueio = feriado/fecho de toda a organização
          const clash = busy.some((b) => (!b.professional_id || b.professional_id === pro.id) &&
            b.starts_at < stop.toJSDate() && b.ends_at > start.toJSDate());
          if (clash) continue;
          out.push({ professionalId: pro.id, professionalName: pro.name, startsAt: start.toUTC().toISO()!, endsAt: stop.toUTC().toISO()!,
            spoken: `${start.setLocale("pt-PT").toFormat("cccc, d 'de' LLLL 'às' HH:mm")} com ${pro.name}` });
          perDay++;
        }
      }
    }
  }
  return out;
}

export async function isOpenNow(db: Db, timezone: string, now = DateTime.now()) {
  const t = now.setZone(timezone);
  const minute = t.hour * 60 + t.minute;
  const r = await db.query(
    `select exists(select 1 from business_hours where professional_id is null and weekday=$1 and start_min<=$2 and end_min>$2)
       and not exists(select 1 from calendar_blocks where professional_id is null and $3 >= starts_at and $3 < ends_at) as open`,
    [t.weekday, minute, t.toJSDate()]);
  return r.rows[0].open as boolean;
}
