import axios from 'axios';
import { clearAuthStorage } from './storage';

// Set VITE_API_URL at build time (e.g. https://your-api.onrender.com/api).
const baseURL = (
  import.meta.env.VITE_API_URL || 'http://localhost:5000/api'
).replace(/\/+$/, '');

export const api = axios.create({
  baseURL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // On a hard refresh several requests can fail at once. Only force a
      // redirect when we are actually on a protected page, otherwise a wrong
      // password on /login would reload the page and hide the error message.
      const { pathname } = window.location;
      const onLoginPage = pathname === '/login';

      clearAuthStorage();

      if (!onLoginPage) {
        window.location.replace('/login');
      }
    }
    return Promise.reject(error);
  }
);
