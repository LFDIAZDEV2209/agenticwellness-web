import { defineConfig, loadEnv } from "vite";
import type { Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { PAID_WELCOME_PATHS } from "./src/account/paidWelcomePaths.ts";

function paidWelcomeAssociations(value: string | undefined): Plugin {
  return {
    name: "paid-welcome-associations",
    apply: "build",
    generateBundle() {
      const fingerprints = [...new Set((value ?? "").split(",")
        .map(entry => entry.trim().toUpperCase()).filter(Boolean))];
      if (fingerprints.some(fingerprint => !/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(fingerprint))) {
        this.error("PAID_WELCOME_ANDROID_SHA256 debe contener huellas SHA-256 con dos puntos.");
      }
      const emitJson = (name: string, data: object) => this.emitFile({
        type: "asset",
        fileName: `.well-known/${name}`,
        source: JSON.stringify(data, null, 2) + "\n",
      });
      emitJson("apple-app-site-association", {
        applinks: {
          details: [{
            appIDs: ["XZSSM34MU6.com.coppadresd.mobile"],
            components: Object.values(PAID_WELCOME_PATHS).map(path => ({ "/": path })),
          }],
        },
      });
      if (fingerprints.length) {
        emitJson("assetlinks.json", [{
          relation: ["delegate_permission/common.handle_all_urls"],
          target: {
            namespace: "android_app",
            package_name: "com.coppadresd.app",
            sha256_cert_fingerprints: fingerprints,
          },
        }]);
      }
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const nativePaidWelcome = env.VITE_PAID_WELCOME_NATIVE === "true" ||
    (mode === "staging" && env.VITE_PAID_ACTIVATION_DEMO === "true");
  // En desarrollo, /api se enruta al API Gateway local (mismo patrón que la app
  // del paciente) para evitar CORS. En producción se usa VITE_GATEWAY_BASE_URL.
  // DEV_PROXY_TARGET (solo desarrollo, no se incrusta en el bundle) permite
  // apuntar el proxy a otro destino, p. ej. una instancia de Auth de pruebas.
  const gatewayTarget = (
    env.DEV_PROXY_TARGET || env.VITE_GATEWAY_BASE_URL || "http://localhost:5080"
  ).replace(/\/+$/, "");

  return {
    plugins: [react(), nativePaidWelcome && paidWelcomeAssociations(env.PAID_WELCOME_ANDROID_SHA256)],
    server: {
      allowedHosts: [".ngrok-free.dev", ".ngrok-free.app"],
      fs: {
        deny: [".env", ".env.*", "**/.git/**", "**/docs/**", "**/.analysis/**"],
      },
      proxy: {
        "/api": { target: gatewayTarget, changeOrigin: true },
      },
    },
  };
});
