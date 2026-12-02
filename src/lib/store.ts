import "server-only";
import { neon } from "@neondatabase/serverless";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isLocale } from "@/i18n/routing";
import { allowLocalFallback } from "./request";
import { LIMITS, NO_MODES, type Answer, type InviteContent, type InviteRecord, type ResponseRow } from "./types";

export type NewInvite = {
  id: string;
  adminHash: string;
  locale: string;
  content: InviteContent;
  creatorIpHash: string;
};

interface Store {
  createInvite(invite: NewInvite): Promise<void>;
  /** 找不到或已過期時回傳 null */
  getInvite(id: string): Promise<InviteRecord | null>;
  countResponses(id: string): Promise<number>;
  /**
   * 新增回覆，回傳回覆編號；editHash 是對方改回覆用的鑰匙雜湊。
   * 同一把鑰匙重送（例如第一次送出後沒收到回應）會覆蓋同一筆，不會多一筆。
   * 邀請失效或回覆已滿時回傳 null；檢查與寫入在同一個原子操作裡。
   */
  addResponse(id: string, answer: Answer, editHash: string): Promise<number | null>;
  /** 對方改回覆：鑰匙對得上才覆蓋原本那筆 */
  updateResponse(id: string, responseId: number, editHash: string, answer: Answer): Promise<boolean>;
  listResponses(id: string): Promise<ResponseRow[]>;
  /** 同一個 IP 對同一則邀請只算一次；回傳是否為新檢舉 */
  addReport(id: string, ipHash: string, reason: string): Promise<boolean>;
  /** 發起人在後台修改內容；連結與回覆不變 */
  updateInvite(id: string, locale: string, content: InviteContent): Promise<void>;
  /** 對方拆信時呼叫；只記第一次的時間 */
  markOpened(id: string): Promise<void>;
  deleteInvite(id: string): Promise<void>;
  /** 刪除過期邀請，回傳被刪掉的照片網址供清理 */
  deleteExpired(): Promise<string[]>;
}

/* ---------------- Neon Postgres ---------------- */

type Row = Record<string, unknown>;

/** 舊資料沒有後來加的欄位，讀出時補上預設值 */
function normalizeContent(content: InviteContent): InviteContent {
  return { ...content, noMode: NO_MODES.includes(content.noMode) ? content.noMode : "run" };
}

function toRecord(row: Row): InviteRecord {
  return {
    id: row.id as string,
    locale: isLocale(row.locale) ? row.locale : "zh-TW",
    content: normalizeContent(row.content as InviteContent),
    adminHash: row.admin_hash as string,
    hidden: row.hidden as boolean,
    reportCount: row.report_count as number,
    openedAt: row.opened_at ? new Date(row.opened_at as string).toISOString() : null,
    createdAt: new Date(row.created_at as string).toISOString(),
    expiresAt: new Date(row.expires_at as string).toISOString(),
  };
}

function createNeonStore(url: string): Store {
  const sql = neon(url);
  let ready: Promise<void> | null = null;

  // 第一次使用時自動建表，部署後不用手動跑 migration
  function ensureSchema() {
    ready ??= (async () => {
      await sql`create table if not exists invites (
        id text primary key,
        admin_hash text not null,
        locale text not null,
        content jsonb not null,
        creator_ip_hash text not null,
        report_count int not null default 0,
        hidden boolean not null default false,
        created_at timestamptz not null default now(),
        expires_at timestamptz not null
      )`;
      // 後來加的欄位；舊表也補上
      await sql`alter table invites add column if not exists opened_at timestamptz`;
      // 回覆筆數：用來在同一個 update 裡檢查上限，避免並行送出超過上限。舊資料先補實際筆數，再設預設值
      await sql`alter table invites add column if not exists response_count int`;
      await sql`create index if not exists invites_expires_idx on invites (expires_at)`;
      await sql`create table if not exists responses (
        id bigserial primary key,
        invite_id text not null references invites(id) on delete cascade,
        answer jsonb not null,
        created_at timestamptz not null default now()
      )`;
      await sql`alter table responses add column if not exists edit_hash text`;
      await sql`update invites set response_count = (select count(*) from responses r where r.invite_id = invites.id)
        where response_count is null`;
      await sql`alter table invites alter column response_count set default 0`;
      await sql`create unique index if not exists responses_edit_hash_idx on responses (invite_id, edit_hash) where edit_hash is not null`;
      await sql`create index if not exists responses_invite_idx on responses (invite_id, created_at desc)`;
      await sql`create table if not exists reports (
        invite_id text not null references invites(id) on delete cascade,
        ip_hash text not null,
        reason text not null,
        created_at timestamptz not null default now(),
        primary key (invite_id, ip_hash)
      )`;
    })().catch((error) => {
      ready = null;
      throw error;
    });
    return ready;
  }

  return {
    async createInvite(invite) {
      await ensureSchema();
      await sql`insert into invites (id, admin_hash, locale, content, creator_ip_hash, expires_at)
        values (${invite.id}, ${invite.adminHash}, ${invite.locale}, ${JSON.stringify(invite.content)}::jsonb,
                ${invite.creatorIpHash}, now() + make_interval(days => ${LIMITS.ttlDays}))`;
    },
    async getInvite(id) {
      await ensureSchema();
      const rows = await sql`select * from invites where id = ${id} and expires_at > now()`;
      return rows[0] ? toRecord(rows[0]) : null;
    },
    async countResponses(id) {
      await ensureSchema();
      const rows = await sql`select count(*)::int as n from responses where invite_id = ${id}`;
      return (rows[0]?.n as number) ?? 0;
    },
    async addResponse(id, answer, editHash) {
      await ensureSchema();
      const json = JSON.stringify(answer);
      // 同一把鑰匙重送：覆蓋原本那筆
      const retry = async () => {
        const rows = await sql`update responses set answer = ${json}::jsonb, created_at = now()
          where invite_id = ${id} and edit_hash = ${editHash}
            and exists (select 1 from invites where id = ${id} and not hidden and expires_at > now())
          returning id`;
        return rows[0] ? Number(rows[0].id) : null;
      };
      const existing = await retry();
      if (existing) return existing;
      try {
        // 佔一個名額與寫入在同一個語句：update 會鎖住邀請那列並重新檢查條件，並行請求不會一起超過上限
        const rows = await sql`with slot as (
            update invites set response_count = coalesce(response_count, 0) + 1
            where id = ${id} and not hidden and expires_at > now()
              and coalesce(response_count, 0) < ${LIMITS.responsesPerInvite}
            returning id
          )
          insert into responses (invite_id, answer, edit_hash)
          select id, ${json}::jsonb, ${editHash} from slot
          returning id`;
        return rows[0] ? Number(rows[0].id) : null;
      } catch (error) {
        // 兩個相同鑰匙的請求同時進來，後到的撞到唯一索引：改成覆蓋先寫入的那筆
        if ((error as { code?: string }).code === "23505") return retry();
        throw error;
      }
    },
    async updateResponse(id, responseId, editHash, answer) {
      await ensureSchema();
      // 更新當下也確認邀請還能回覆（沒被刪、沒隱藏、沒過期）
      const rows = await sql`update responses set answer = ${JSON.stringify(answer)}::jsonb, created_at = now()
        where id = ${responseId} and invite_id = ${id} and edit_hash = ${editHash}
          and exists (select 1 from invites where id = ${id} and not hidden and expires_at > now())
        returning id`;
      return rows.length > 0;
    },
    async listResponses(id) {
      await ensureSchema();
      const rows = await sql`select id, answer, created_at from responses where invite_id = ${id} order by created_at desc`;
      return rows.map((row) => ({
        id: Number(row.id),
        answer: row.answer as Answer,
        createdAt: new Date(row.created_at as string).toISOString(),
      }));
    },
    async addReport(id, ipHash, reason) {
      await ensureSchema();
      const inserted = await sql`insert into reports (invite_id, ip_hash, reason) values (${id}, ${ipHash}, ${reason})
        on conflict do nothing returning invite_id`;
      if (!inserted.length) return false;
      await sql`update invites set report_count = report_count + 1,
        hidden = (report_count + 1 >= ${LIMITS.reportsToHide}) where id = ${id}`;
      return true;
    },
    async updateInvite(id, locale, content) {
      await ensureSchema();
      await sql`update invites set locale = ${locale}, content = ${JSON.stringify(content)}::jsonb where id = ${id}`;
    },
    async markOpened(id) {
      await ensureSchema();
      await sql`update invites set opened_at = now() where id = ${id} and opened_at is null`;
    },
    async deleteInvite(id) {
      await ensureSchema();
      await sql`delete from invites where id = ${id}`;
    },
    async deleteExpired() {
      await ensureSchema();
      const rows = await sql`delete from invites where expires_at <= now() returning content`;
      return rows.flatMap((row) => (row.content as InviteContent).photos ?? []);
    },
  };
}

/* ---------------- 本機檔案（只供開發） ---------------- */

type LocalData = {
  invites: Record<string, InviteRecord & { creatorIpHash: string }>;
  responses: Record<string, (ResponseRow & { editHash?: string })[]>;
  reports: Record<string, string[]>;
  seq: number;
};

function createLocalStore(): Store {
  const dir = path.join(process.cwd(), ".data");
  const file = path.join(dir, "dev-db.json");

  function load(): LocalData {
    if (!existsSync(file)) return { invites: {}, responses: {}, reports: {}, seq: 0 };
    return JSON.parse(readFileSync(file, "utf8")) as LocalData;
  }
  function save(data: LocalData) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(file, JSON.stringify(data, null, 2));
  }
  function alive(record: InviteRecord | undefined) {
    return record && Date.parse(record.expiresAt) > Date.now() ? record : null;
  }

  return {
    async createInvite(invite) {
      const data = load();
      const now = new Date();
      data.invites[invite.id] = {
        id: invite.id,
        locale: isLocale(invite.locale) ? invite.locale : "zh-TW",
        content: invite.content,
        adminHash: invite.adminHash,
        creatorIpHash: invite.creatorIpHash,
        hidden: false,
        reportCount: 0,
        openedAt: null,
        createdAt: now.toISOString(),
        expiresAt: new Date(now.getTime() + LIMITS.ttlDays * 86400_000).toISOString(),
      };
      save(data);
    },
    async getInvite(id) {
      const record = alive(load().invites[id]);
      if (!record) return null;
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { creatorIpHash, ...rest } = record as InviteRecord & { creatorIpHash: string };
      return { ...rest, openedAt: rest.openedAt ?? null, content: normalizeContent(rest.content) };
    },
    async countResponses(id) {
      return load().responses[id]?.length ?? 0;
    },
    async addResponse(id, answer, editHash) {
      // load 到 save 之間沒有 await，同一個行程裡不會交錯
      const data = load();
      const invite = alive(data.invites[id]);
      if (!invite || invite.hidden) return null;
      const list = data.responses[id] ?? [];
      const existing = list.find((r) => r.editHash === editHash);
      if (existing) {
        data.responses[id] = [{ ...existing, answer, createdAt: new Date().toISOString() }, ...list.filter((r) => r !== existing)];
        save(data);
        return existing.id;
      }
      if (list.length >= LIMITS.responsesPerInvite) return null;
      data.seq += 1;
      (data.responses[id] ??= []).unshift({ id: data.seq, answer, createdAt: new Date().toISOString(), editHash });
      save(data);
      return data.seq;
    },
    async updateResponse(id, responseId, editHash, answer) {
      const data = load();
      const invite = alive(data.invites[id]);
      if (!invite || invite.hidden) return false;
      const list = data.responses[id] ?? [];
      const row = list.find((r) => r.id === responseId && r.editHash === editHash);
      if (!row) return false;
      // 改過的回覆移到最上面，時間換成這次
      data.responses[id] = [{ ...row, answer, createdAt: new Date().toISOString() }, ...list.filter((r) => r !== row)];
      save(data);
      return true;
    },
    async listResponses(id) {
      return (load().responses[id] ?? []).map(({ id: rid, answer, createdAt }) => ({ id: rid, answer, createdAt }));
    },
    async addReport(id, ipHash) {
      const data = load();
      const list = (data.reports[id] ??= []);
      if (list.includes(ipHash) || !data.invites[id]) return false;
      list.push(ipHash);
      const invite = data.invites[id];
      invite.reportCount += 1;
      invite.hidden = invite.reportCount >= LIMITS.reportsToHide;
      save(data);
      return true;
    },
    async updateInvite(id, locale, content) {
      const data = load();
      if (!data.invites[id]) return;
      data.invites[id].locale = isLocale(locale) ? locale : data.invites[id].locale;
      data.invites[id].content = content;
      save(data);
    },
    async markOpened(id) {
      const data = load();
      const invite = data.invites[id];
      if (!invite || invite.openedAt) return;
      invite.openedAt = new Date().toISOString();
      save(data);
    },
    async deleteInvite(id) {
      const data = load();
      delete data.invites[id];
      delete data.responses[id];
      delete data.reports[id];
      save(data);
    },
    async deleteExpired() {
      const data = load();
      const photos: string[] = [];
      for (const [id, invite] of Object.entries(data.invites)) {
        if (Date.parse(invite.expiresAt) <= Date.now()) {
          photos.push(...invite.content.photos);
          delete data.invites[id];
          delete data.responses[id];
          delete data.reports[id];
        }
      }
      save(data);
      return photos;
    },
  };
}

let store: Store | null = null;

export function getStore(): Store {
  if (store) return store;
  const url = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
  if (url) store = createNeonStore(url);
  else if (allowLocalFallback()) store = createLocalStore();
  else throw new Error("DATABASE_URL is not set");
  return store;
}
