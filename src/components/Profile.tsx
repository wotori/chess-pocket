import { useEffect, useMemo, useState } from "react";
import { api } from "../services/auth";
import type { GameRow, User } from "../types";
export function Profile({
  login,
  user,
  rows,
  resume,
  status,
}: {
  login: string | null;
  user: User | null;
  rows: GameRow[];
  resume: (r: GameRow) => void;
  status: string;
}) {
  const [code, setCode] = useState(""),
    [msg, message] = useState("");
  useEffect(() => {
    if (code) {
      const t = setTimeout(() => setCode(""), 300000);
      return () => clearTimeout(t);
    }
  }, [code]);
  const catalog = useMemo(
    () => (user ? new Map(rows.map((row) => [row.id, row])) : null),
    [user, rows],
  );
  if (!login) return null;
  if (!user || !catalog) {
    const ekza = new URL(login);
    ekza.searchParams.set("provider", "ekza");
    return (
      <div id="profile" className="account sign-in">
        <div>
          <b>Мои партии</b>
          <small>
            {new URLSearchParams(location.search).get("login") === "failed"
              ? "Не удалось войти. Попробуйте ещё раз."
              : "Сохраняйте избранное и продолжайте с последнего хода на любом устройстве."}
          </small>
        </div>
        <div className="account-logins">
          <a href={ekza.href}>Войти через Ekza</a>
          <a className="zhong-login" href={login}>
            Войти через Zhong
          </a>
        </div>
      </div>
    );
  }
  const studies = Array.from(user.byGame.values()).sort(
    (a, b) => b.updated - a.updated,
  );
  const recent = studies.find((s) => catalog.has(s.game)),
    row = recent && catalog.get(recent.game);
  async function action(path: string) {
    if (!user) return;
    try {
      user.flush?.();
      await user.queue;
      const data = await api<{ code?: string }>(path, user.session);
      if (path === "logout") {
        location.replace("/");
        return;
      }
      setCode(data.code || "");
      message(data.code ? "" : "Устройства отключены");
    } catch (e) {
      message(e instanceof Error ? e.message : String(e));
    }
  }
  return (
    <div className="account" id="profile">
      <div className="split">
        <b>{user.name}</b>
        <button onClick={() => action("logout")}>Выйти</button>
      </div>
      <small>
        Партий в истории · {studies.length}　 До конца ·{" "}
        {studies.filter((s) => s.completed).length}
      </small>
      {row && recent && (
        <button onClick={() => resume(row)}>
          Продолжить · {row.white} — {row.black} · {recent.ply}/{recent.total}
        </button>
      )}
      <details>
        <summary>Мои партии и M5Stack</summary>
        <button onClick={() => action("pair")}>Код для Cardputer</button>
        <button onClick={() => action("revoke")}>Отключить устройства</button>
        {code && (
          <p>
            <b>{code}</b> · 5 минут. На устройстве нажмите P, введите код и
            нажмите Enter. Затем U обновит избранное и историю, Y откроет
            последнюю партию.
          </p>
        )}
        <p>После синхронизации с Cardputer обновите страницу.</p>
        <div className="history">
          {studies.map((s) => {
            const r = catalog.get(s.game);
            return (
              r && (
                <button key={s.game} onClick={() => resume(r)}>
                  {r.white} — {r.black} · {s.ply}/{s.total}
                  {s.completed ? " ✓" : ""}
                </button>
              )
            );
          })}
        </div>
      </details>
      <small role="status">
        {status} {msg}
      </small>
    </div>
  );
}
