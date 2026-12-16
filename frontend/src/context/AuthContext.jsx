import { createContext, useContext, useEffect, useState } from "react";
import API_URL from "../config";
import {
  refreshAccessToken,
  setAccessToken,
  setOnSessionExpired,
} from "../api/client";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [merchant, setMerchant] = useState(null);
  const [isRestoring, setIsRestoring] = useState(true);

  useEffect(() => {
    setOnSessionExpired(() => {
      setAccessToken(null);
      setMerchant(null);
    });

    const restoreSession = async () => {
      const data = await refreshAccessToken();
      if (data?.merchant) {
        setMerchant(data.merchant);
      }
      setIsRestoring(false);
    };

    restoreSession();

    return () => {
      setOnSessionExpired(null);
    };
  }, []);

  const login = async (email, password) => {
    const response = await fetch(`${API_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ email, password }),
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || data.error || "Login failed.");
    }

    setAccessToken(data.accessToken);
    setMerchant(data.merchant);
    return data.merchant;
  };

  const register = async (name, email, password) => {
    const response = await fetch(`${API_URL}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ name, email, password }),
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || data.error || "Registration failed.");
    }

    setAccessToken(data.accessToken);
    setMerchant(data.merchant);
    return data.merchant;
  };

  const logout = async () => {
    try {
      await fetch(`${API_URL}/api/auth/logout`, {
        method: "POST",
        credentials: "include",
      });
    } finally {
      setAccessToken(null);
      setMerchant(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{ merchant, isRestoring, login, register, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider.");
  }
  return context;
}

export function ProtectedRoute({ children, fallback }) {
  const { merchant, isRestoring } = useAuth();

  if (isRestoring) {
    return <p className="empty-state">Restoring session...</p>;
  }

  if (!merchant) {
    return fallback || null;
  }

  return children;
}
