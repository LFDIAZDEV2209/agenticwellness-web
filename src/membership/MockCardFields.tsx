import { Icon } from "../components/Icon";

/**
 * Datos de tarjeta de la demostración. Viven solo en el estado de React:
 * sin atributo `name`, sin autocompletado, sin almacenamiento y sin envío.
 */
export type MockCard = {
  number: string;
  holder: string;
  exp: string;
  csc: string;
};

export const EMPTY_CARD: MockCard = { number: "", holder: "", exp: "", csc: "" };

type MockCardField = keyof MockCard;
type CheckoutCopy = Record<
  | "cardTitle" | "cardNumber" | "cardName" | "expiry" | "csc" | "numberHint" | "expiryHint"
  | "expiryPlaceholder" | "cscHint" | "demoCard" | "errorCard" | "errorForm",
  string
>;

const FIELD_IDS: Record<MockCardField, string> = {
  number: "m-card",
  holder: "m-ccname",
  exp: "m-exp",
  csc: "m-csc",
};

export const digitsOf = (value: string, max = 19) =>
  value.replace(/\D/g, "").slice(0, max);

/** Grupos de 4 dígitos, admite tarjetas de 13 a 19 dígitos. */
export const formatCardNumber = (value: string) =>
  digitsOf(value).replace(/(\d{4})(?=\d)/g, "$1 ").trim();

/** Vencimiento autoformateado como MM/AA. */
export const formatExpiry = (value: string) => {
  const d = digitsOf(value, 4);
  return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
};

/** Verificación de Luhn (13 a 19 dígitos). */
export function luhnValid(value: string): boolean {
  const n = value.replace(/\D/g, "");
  if (n.length < 13 || n.length > 19) return false;
  let sum = 0;
  let double = false;
  for (let i = n.length - 1; i >= 0; i--) {
    let digit = Number(n[i]);
    if (double) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    double = !double;
  }
  return sum % 10 === 0;
}

/** Campos inválidos, en el orden visual del formulario. */
export function invalidCardFields(card: MockCard): MockCardField[] {
  const checks: Record<MockCardField, boolean> = {
    number: luhnValid(card.number),
    holder: card.holder.trim().length >= 2,
    exp: /^(0[1-9]|1[0-2])\/\d{2}$/.test(card.exp),
    csc: /^\d{3,4}$/.test(card.csc),
  };
  return (Object.keys(FIELD_IDS) as MockCardField[]).filter((field) => !checks[field]);
}

/** Lleva el foco al primer campo inválido (accesible y sin esperar al render). */
export function focusFirstInvalid(invalid: MockCardField[]) {
  if (invalid.length) document.getElementById(FIELD_IDS[invalid[0]])?.focus();
}

export function MockCardFields({
  card,
  onChange,
  errors,
  disabled,
  copy,
}: {
  card: MockCard;
  onChange: (next: MockCard) => void;
  /** Campos a marcar como inválidos (vacío mientras no se intente enviar). */
  errors: MockCardField[];
  disabled?: boolean;
  copy: CheckoutCopy;
}) {
  const field = (name: MockCardField, message: string, hint?: string) => {
    const invalid = errors.includes(name);
    const id = FIELD_IDS[name];
    return {
      className: `m-field${invalid ? " has-error" : ""}`,
      input: {
        id,
        type: "text",
        autoComplete: "off",
        autoCorrect: "off",
        spellCheck: false,
        disabled,
        "aria-invalid": invalid || undefined,
        "aria-describedby": [hint && `${id}-hint`, "m-card-sample", invalid && `${id}-error`]
          .filter(Boolean).join(" "),
      } as const,
      error: (
        <span className="m-error" id={`${id}-error`} role="alert">
          {invalid ? message : ""}
        </span>
      ),
    };
  };
  const number = field("number", copy.errorCard, copy.numberHint);
  const holder = field("holder", copy.errorForm);
  const exp = field("exp", copy.errorForm, copy.expiryHint);
  const csc = field("csc", copy.errorForm, copy.cscHint);

  return (
    <fieldset className="m-fieldset is-card">
      <legend>
        <Icon name="card" size={17} />
        {copy.cardTitle}
      </legend>
      <p className="m-hint" id="m-card-sample">{copy.demoCard}</p>
      <div className={number.className}>
        <label htmlFor="m-card">{copy.cardNumber}</label>
        <span className="m-hint" id="m-card-hint">{copy.numberHint}</span>
        <input
          {...number.input}
          inputMode="numeric"
          maxLength={23}
          placeholder="1234 5678 9012 3456"
          enterKeyHint="next"
          value={card.number}
          onChange={(e) => onChange({ ...card, number: formatCardNumber(e.target.value) })}
        />
        {number.error}
      </div>
      <div className={holder.className}>
        <label htmlFor="m-ccname">{copy.cardName}</label>
        <input
          {...holder.input}
          maxLength={50}
          enterKeyHint="next"
          value={card.holder}
          onChange={(e) => onChange({ ...card, holder: e.target.value })}
        />
        {holder.error}
      </div>
      <div className="m-field-row">
        <div className={exp.className}>
          <label htmlFor="m-exp">{copy.expiry}</label>
          <span className="m-hint" id="m-exp-hint">{copy.expiryHint}</span>
          <input
            {...exp.input}
            inputMode="numeric"
            maxLength={5}
            placeholder={copy.expiryPlaceholder}
            enterKeyHint="next"
            value={card.exp}
            onChange={(e) => onChange({ ...card, exp: formatExpiry(e.target.value) })}
          />
          {exp.error}
        </div>
        <div className={csc.className}>
          <label htmlFor="m-csc">{copy.csc}</label>
          <span className="m-hint" id="m-csc-hint">{copy.cscHint}</span>
          <input
            {...csc.input}
            inputMode="numeric"
            maxLength={4}
            enterKeyHint="done"
            value={card.csc}
            onChange={(e) => onChange({ ...card, csc: digitsOf(e.target.value, 4) })}
          />
          {csc.error}
        </div>
      </div>
    </fieldset>
  );
}
