import { useState } from "react";
import axios from "axios";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function Login({ onAuth }) {
  const [mode, setMode] = useState("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [gender, setGender] = useState("male");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setErr(""); setLoading(true);
    try {
      const url = mode === "login" ? `${API}/auth/login` : `${API}/auth/register`;
      const body = mode === "login" ? { username, password } : { username, password, gender };
      const res = await axios.post(url, body);
      onAuth(res.data.token);
    } catch (e2) {
      setErr(e2.response?.data?.detail || "Erro. Tente novamente.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-bg">
      <div className="login-card" data-testid="login-card">
        <h1 className="login-title">STEIN</h1>
        <div className="login-subtitle">— WORLD —</div>
        <div className="login-tabs">
          <button data-testid="tab-login" onClick={() => setMode("login")}
            className={`login-tab ${mode === "login" ? "active" : ""}`}>LOGIN</button>
          <button data-testid="tab-register" onClick={() => setMode("register")}
            className={`login-tab ${mode === "register" ? "active" : ""}`}>REGISTRAR</button>
        </div>
        <form onSubmit={submit}>
          <label className="field-label">Nome do usuário:</label>
          <input data-testid="input-username" className="field-input" value={username}
            onChange={(e) => setUsername(e.target.value)} maxLength={20} required />
          <label className="field-label">Senha:</label>
          <input data-testid="input-password" className="field-input" type="password" value={password}
            onChange={(e) => setPassword(e.target.value)} required />
          {mode === "register" && (
            <>
              <label className="field-label">Personagem:</label>
              <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
                <button type="button" data-testid="gender-male"
                  onClick={() => setGender("male")}
                  className="login-tab"
                  style={{ opacity: gender === "male" ? 1 : 0.6, flex: 1 }}>♂ Homem</button>
                <button type="button" data-testid="gender-female"
                  onClick={() => setGender("female")}
                  className="login-tab"
                  style={{ opacity: gender === "female" ? 1 : 0.6, flex: 1 }}>♀ Mulher</button>
              </div>
            </>
          )}
          <button data-testid="submit-auth" type="submit" className="btn-primary" disabled={loading}>
            {loading ? "..." : mode === "login" ? "ENTRAR NO MUNDO" : "CRIAR PERSONAGEM"}
          </button>
          {err && <div className="error-msg" data-testid="auth-error">{err}</div>}
        </form>
      </div>
    </div>
  );
}
