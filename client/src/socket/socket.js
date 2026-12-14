import { io } from "socket.io-client";
import baseUrl from "../constants/baseUrl";

export const socket = io(baseUrl, {
    autoConnect: false
});
