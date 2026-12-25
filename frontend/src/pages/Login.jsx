import { useState } from "react";
import { Link,useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
export default function Login(){const [email,setEmail]=useState("");const [password,setPassword]=useState("");const [error,setError]=useState("");const {login}=useAuth();const nav=useNavigate();
async function submit(e){e.preventDefault();try{await login(email,password);nav("/");}catch(err){setError(err.response?.data?.message||"Login failed");}}
return <main className="auth-page"><form className="auth-card" onSubmit={submit}><Link className="brand" to="/">🏏 Krikbuzz <b>Live</b></Link><h1>Welcome back</h1><label>Email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required/></label><label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required/></label>{error&&<p className="error">{error}</p>}<button className="button">Login</button><p className="muted">New here? <Link to="/signup">Create an account</Link></p></form></main>}
