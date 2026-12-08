import { io } from "socket.io-client";
import { API_BASE_URL } from "./api";

export function connectSocket(token) {
  return io(API_BASE_URL, {
    auth: { token },
    withCredentials: true
  });
}
