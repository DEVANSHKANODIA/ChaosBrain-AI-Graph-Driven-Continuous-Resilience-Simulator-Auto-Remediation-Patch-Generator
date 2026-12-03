import axios from "axios";

export const API_TIMEOUT_MS = 45000;
// Single source of truth for every frontend -> backend request.
export const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";
export const api = axios.create({ baseURL: API_BASE_URL, timeout: API_TIMEOUT_MS });
