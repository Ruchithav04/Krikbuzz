import { createContext, useContext, useState } from "react";
import api from "../services/api";
const AuthContext = createContext(null);
export function AuthProvider({ children }) {
  const [user,setUser] = useState(() => JSON.parse(localStorage.getItem("krikbuzz_user") || "null"));
  async function login(email,password) {
    const {data} = await api.post("/auth/login",{email,password});
    localStorage.setItem("krikbuzz_token",data.token);
    localStorage.setItem("krikbuzz_user",JSON.stringify(data.user)); setUser(data.user);
  }
  async function signup(name,email,password) {
    const {data} = await api.post("/auth/signup",{name,email,password});
    localStorage.setItem("krikbuzz_token",data.token);
    localStorage.setItem("krikbuzz_user",JSON.stringify(data.user)); setUser(data.user);
  }
  function logout() { localStorage.removeItem("krikbuzz_token"); localStorage.removeItem("krikbuzz_user"); setUser(null); }
  return <AuthContext.Provider value={{user,login,signup,logout}}>{children}</AuthContext.Provider>;
}
export const useAuth = () => useContext(AuthContext);
