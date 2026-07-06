import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { useEffect, useState } from "react";
import Login from "./pages/Login";
import Game from "./pages/Game";
import "./App.css";

function App() {
  const [token, setToken] = useState(localStorage.getItem("stein_token") || "");

  const setAndSave = (t) => {
    if (t) localStorage.setItem("stein_token", t);
    else localStorage.removeItem("stein_token");
    setToken(t);
  };

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={token ? <Navigate to="/game" /> : <Login onAuth={setAndSave} />} />
        <Route path="/game" element={token ? <Game token={token} onLogout={() => setAndSave("")} /> : <Navigate to="/" />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
