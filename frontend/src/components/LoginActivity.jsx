import { useEffect, useState } from "react";
import api, { errMsg } from "../api";

const fmt = (d) =>
  d
    ? new Date(d).toLocaleString("en-LK", {
        timeZone: "Asia/Colombo",
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "—";
const duration = (m) =>
  m == null ? "—" : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
const STATUS = {
  active: ["Active now", "text-green-700"],
  logged_out: ["Logged out", "text-slate-600"],
  expired: ["Session expired", "text-amber-700"],
};

// Admin view: when each user logged in and out.
export default function LoginActivity({ users = [] }) {
  const [rows, setRows] = useState(null);
  const [user, setUser] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    setError("");
    api
      .get("/users/sessions", { params: user ? { user } : {} })
      .then((r) => live && setRows(r.data))
      .catch((e) => live && (setRows([]), setError(errMsg(e))));
    return () => {
      live = false;
    };
  }, [user]);
  return (
    <div className="card space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="font-semibold">Login activity</div>
          <p className="text-xs text-slate-500">
            When each user logged in and out (Colombo time). Sessions closed
            without "Log out" end when they expire; "Last active" shows the
            last time the user used the system.
          </p>
        </div>
        <select
          className="input w-auto py-1 text-xs"
          value={user}
          onChange={(e) => setUser(e.target.value)}
          aria-label="Filter login activity by user"
        >
          <option value="">All users</option>
          {users.map((u) => (
            <option key={u._id} value={u._id}>
              {u.name}
            </option>
          ))}
        </select>
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
      {!rows ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : !rows.length ? (
        <p className="text-sm text-slate-500">No logins recorded yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr>
                <th className="th">User</th>
                <th className="th">Logged in</th>
                <th className="th">Last active</th>
                <th className="th">Logged out</th>
                <th className="th">Duration</th>
                <th className="th">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const [label, color] = STATUS[r.status] || STATUS.logged_out;
                return (
                  <tr key={r._id}>
                    <td className="td">
                      <b>{r.name}</b>
                      <span className="block text-xs text-slate-500">
                        {r.role === "admin" ? "Admin" : "Staff"}
                      </span>
                    </td>
                    <td className="td whitespace-nowrap">{fmt(r.loginAt)}</td>
                    <td className="td whitespace-nowrap">{fmt(r.lastSeenAt)}</td>
                    <td className="td whitespace-nowrap">{fmt(r.endedAt)}</td>
                    <td className="td whitespace-nowrap">
                      {duration(r.durationMinutes)}
                    </td>
                    <td className={`td whitespace-nowrap ${color}`}>{label}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
