import { forwardRef, type ButtonHTMLAttributes, type ComponentProps, type ReactNode } from "react";
import Link from "next/link";
import clsx from "clsx";
import { Icon, type IconName } from "./Icon";
import { kinds, type Kind } from "./kinds";

interface ButtonLook {
  /** main: the one thing to do here. plain: everything else. danger: deletes. */
  variant?: "main" | "plain" | "danger";
  /** Fill with a kind's colour, such as pink for "New note". */
  kind?: Kind;
  icon?: IconName;
}

function buttonClass({ variant = "plain", kind }: ButtonLook, className?: string) {
  const fill = kind ? kinds[kind].fill : variant === "main" ? "bg-task" : "bg-panel";
  return clsx(
    "pixel-box inline-flex min-h-[46px] items-center justify-center gap-2 px-4 font-pixel text-pixel transition-transform duration-75 active:translate-y-[3px] disabled:pointer-events-none disabled:opacity-50",
    fill,
    fill !== "bg-panel" ? "text-on-fill" : variant === "danger" ? "text-late" : "text-ink",
    variant === "main" && "pixel-ink",
    className
  );
}

const inside = (icon: IconName | undefined, children: ReactNode) => (
  <>
    {icon && <Icon name={icon} size={19} />}
    {children}
  </>
);

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, ButtonLook {
  /** Turns it off while a save is running. */
  busy?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant, kind, icon, busy, disabled, className, type = "button", children, ...rest },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={buttonClass({ variant, kind }, className)}
      {...rest}
    >
      {inside(icon, children)}
    </button>
  );
});

export type ButtonLinkProps = ComponentProps<typeof Link> & ButtonLook;

/** A link that looks like a button. */
export function ButtonLink({ variant, kind, icon, className, children, ...rest }: ButtonLinkProps) {
  return (
    <Link className={buttonClass({ variant, kind }, className)} {...rest}>
      {inside(icon, children)}
    </Link>
  );
}

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: IconName;
  /** Read out by screen readers. */
  label: string;
  filled?: boolean;
}

/** A bare 44px icon. */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { icon, label, filled, className, type = "button", ...rest },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      className={clsx("grid h-11 w-11 shrink-0 place-items-center disabled:opacity-50", className)}
      {...rest}
    >
      <Icon name={icon} filled={filled} />
    </button>
  );
});
