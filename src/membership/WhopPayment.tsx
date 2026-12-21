import { loadWhop } from "@whop/elements";
import {
  Checkout,
  CheckoutElement,
  WhopElements,
  type Appearance as WhopAppearance,
} from "@whop/elements-react";
import { useState } from "react";
import { returnUrl, type WhopEnvironment } from "./whopCheckout";

// Se carga con el chunk del pago: el script de Whop no viaja en la página inicial.
let sdk = loadWhop();

/** Marca nácar dentro del checkout: violeta de marca, grises malva y botón con gradiente. */
function appearanceFor(theme: "light" | "dark"): WhopAppearance {
  const dark = theme === "dark";
  return {
    theme: { appearance: theme, accentColor: "violet", grayColor: "mauve", successColor: "jade" },
    classes: {
      "whop-CheckoutPayButton": {
        // Whop solo admite colores planos aquí: sin gradientes.
        backgroundColor: dark ? "#8f7cf0" : "#5a34c4",
        color: "#ffffff",
        borderRadius: "14px",
        fontWeight: "800",
        letterSpacing: "0.01em",
        boxShadow: dark ? "none" : "0 10px 24px -12px rgba(99, 64, 192, 0.7)",
      },
      "whop-CheckoutPrice": { color: dark ? "#e9e4ff" : "#2a1f5c" },
      "whop-CheckoutSeller": { fontWeight: "700" },
    },
  };
}

export interface WhopPaymentProps {
  environment: WhopEnvironment;
  checkoutConfigurationId: string;
  email: string;
  /** Prellena el titular para no pedir dos veces el nombre. */
  memberName: string;
  language: "es" | "en";
  theme: "light" | "dark";
  labels: { loading: string; loadError: string; retry: string };
  /** El navegador nunca activa: solo avisa para empezar a consultar el estado. */
  onComplete: () => void;
}

/** Checkout embebido de Whop. Cada orden monta uno propio y nunca se reconfigura. */
export default function WhopPayment({
  environment,
  checkoutConfigurationId,
  email,
  memberName,
  language,
  theme,
  labels,
  onComplete,
}: WhopPaymentProps) {
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  if (failed)
    return (
      <div className="m-whop-error" role="alert">
        <p>{labels.loadError}</p>
        <button
          type="button"
          className="m-ghost"
          onClick={() => {
            sdk = sdk.retry();
            setFailed(false);
            setAttempt((n) => n + 1);
          }}
        >
          {labels.retry}
        </button>
      </div>
    );

  return (
    <WhopElements
      key={attempt}
      elements={sdk}
      environment={environment}
      locale={language}
      appearance={appearanceFor(theme)}
      // Web de salud: sin píxel publicitario de Whop ni enlace de identidad con su red de anuncios.
      skipPixel
      onLoadError={() => setFailed(true)}
    >
      <Checkout
        checkoutConfiguration={checkoutConfigurationId}
        returnUrl={returnUrl()}
        locale={language}
        onComplete={(result) => {
          if (result.result === "payment") onComplete();
        }}
        fallback={
          <p className="m-whop-loading" role="status">
            <span className="aw-action-spinner" aria-hidden="true" />
            {labels.loading}
          </p>
        }
      >
        <CheckoutElement
          className="m-whop-frame"
          buyerEmail={email}
          lockBuyerEmail
          defaultValues={{ billingDetails: { name: memberName } }}
        />
      </Checkout>
    </WhopElements>
  );
}
