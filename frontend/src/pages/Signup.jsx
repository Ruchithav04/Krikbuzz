import { useState } from "react";
import { Link,useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
export default function Signup(){const [name,setName]=useState("");const [email,setEmail]=useState("");const [password,setPassword]=useState("");const [error,setError]=useState("");const {signup}=useAuth();const nav=useNavigate();
async function submit(e){e.preventDefault();try{await signup(name,email,password);nav("/");}catch(err){setError(err.response?.data?.message||"Signup failed");}}
return <main className="auth-page"><form className="auth-card" onSubmit={submit}><Link className="brand" to="/">🏏 Krikbuzz <b>Live</b></Link><h1>Create account</h1><label>Name<input value={name} onChange={e=>setName(e.target.value)} required/></label><label>Email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required/></label><label>Password<input type="password" minLength="8" value={password} onChange={e=>setPassword(e.target.value)} required/></label>{error&&<p className="error">{error}</p>}<button className="button">Sign up</button><p className="muted">Already registered? <Link to="/login">Login</Link></p></form></main>}
