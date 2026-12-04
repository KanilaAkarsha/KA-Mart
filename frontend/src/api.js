import axios from "axios";
import { notifyAuthChange } from "./utils";
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "/api",
  timeout: 30000, // never leave the UI spinning on a dead connection
});
api.interceptors.request.use((c) => {
  const t = localStorage.getItem("kam_token");
  if (t) c.headers.Authorization = `Bearer ${t}`;
  return c;
});
api.interceptors.response.use(
  (r) => r,
  (e) => {
    if (e.response?.status === 401 && !location.pathname.includes("login")) {
      localStorage.removeItem("kam_token");
      localStorage.removeItem("kam_user");
      notifyAuthChange();
      location.href = "/login";
    }
    return Promise.reject(e);
  },
);
export const errMsg = (e) =>
  (e.code === "ECONNABORTED" &&
    "The server took too long to respond. Check your connection and try again.") ||
  (!e.response &&
    e.code === "ERR_NETWORK" &&
    "Cannot reach the server. Check your internet connection.") ||
  e.response?.data?.details
    ?.map((d) => `${d.path.join(".")}: ${d.message}`)
    .join("; ") ||
  e.response?.data?.error ||
  e.message;
export default api;
