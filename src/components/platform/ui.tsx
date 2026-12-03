"use client";

import { ButtonHTMLAttributes, forwardRef, HTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { useSavedDarkTheme } from "@/lib/useSavedTheme";
import "@/components/refine/refine-tokens.css";
import "@/components/refine/refine-ui.css";
import "./platform.css";

// /platform in the New design: the same Refine classes as /admin (.card, .btn, .field/.control, .badge), wrapped in
// small components with the props the platform pages already used.

/** Root of every /platform page. `.refine-legacy` maps the Tailwind tokens (text-muted, border-border, ...) to Refine. */
export function PlatformRoot({ className, children }: { className?: string; children: ReactNode }) {
  const dark = useSavedDarkTheme();
  return <div className={cn("refine-ds refine-legacy pf-root", dark && "theme-dark", className)}>{children}</div>;
}

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("card", className)} {...props} />;
}

export function CardHeader({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("card-h", className)} {...props} />;
}

export function CardTitle(props: HTMLAttributes<HTMLHeadingElement>) {
  return <h3 {...props} />;
}

export function CardContent({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("card-b", className)} {...props} />;
}

type Variant = "primary" | "secondary" | "ghost" | "danger";
const VARIANT: Record<Variant, string> = { primary: "btn-primary", secondary: "btn-outline", ghost: "btn-ghost", danger: "btn-danger" };

export const Button = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" | "lg" }
>(({ className, variant = "primary", size = "md", type = "button", ...props }, ref) => (
  <button
    ref={ref}
    type={type}
    className={cn("btn", VARIANT[variant], size === "sm" && "btn-sm", size === "lg" && "btn-lg", className)}
    {...props}
  />
));
Button.displayName = "Button";

export function Field({ label, help, children }: { label: string; help?: ReactNode; children: ReactNode }) {
  return (
    <label className="field">
      <span className="label">{label}</span>
      {children}
      {help && <span className="help">{help}</span>}
    </label>
  );
}

/** A Refine .control around an input; `className` sizes the control, `prefix` is shown inside it before the text. */
export function Input({ className, prefix, ...props }: InputHTMLAttributes<HTMLInputElement> & { prefix?: string }) {
  return (
    <span className={cn("control", className)}>
      {prefix && (
        <>
          <span className="addon" aria-hidden="true">
            {prefix}
          </span>
          <span className="addon-sep" aria-hidden="true" />
        </>
      )}
      <input {...props} />
    </span>
  );
}

export function Select({ className, small, ...props }: SelectHTMLAttributes<HTMLSelectElement> & { small?: boolean }) {
  return (
    <span className={cn("control", small && "control-sm", className)}>
      <select {...props} />
    </span>
  );
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <span className={cn("control ta", className)}>
      <textarea {...props} />
    </span>
  );
}

type Tone = "success" | "danger" | "warning" | "info" | "neutral";

export function Badge({ tone = "neutral", className, ...props }: HTMLAttributes<HTMLSpanElement> & { tone?: Tone }) {
  return <span className={cn("badge", tone !== "neutral" && `badge-${tone}`, className)} {...props} />;
}

export function PageHead({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="page-h">
      <div className="ttl">
        <h1 className="t-h1">{title}</h1>
        {subtitle && <p className="t-body-sm">{subtitle}</p>}
      </div>
      {actions && <div className="acts">{actions}</div>}
    </div>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  return <p className="help is-error">{children}</p>;
}
