"use client";

import { useEffect, useRef } from "react";
import { sanitizeRichText } from "@/components/RichText";

function descriptionText(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent?.replace(/\u00a0/g, " ") ?? "";
  if (!(node instanceof HTMLElement)) return "";

  const content = Array.from(node.childNodes, descriptionText).join("");
  if (node.tagName === "BR") return "\n";
  if (node.matches("div,p,h2,h3,h4,li,blockquote")) return "\n" + content.replace(/\n$/, "");
  if (node.matches("b,strong")) {
    return content.replace(/[^\n]+/g, line => line.replace(/^(\s*)(\S(?:.*\S)?)(\s*)$/, "$1**$2**$3"));
  }
  return content;
}

export default function ProviderDescriptionEditor({ label, value, onChange, disabled, className = "" }: {
  label: string;
  value: string;
  disabled: boolean;
  className?: string;
  onChange: (value: string) => void;
}) {
  const editor = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const field = editor.current;
    if (field && document.activeElement !== field) field.innerHTML = sanitizeRichText(value);
  }, [value]);

  function sync() {
    const field = editor.current;
    if (!field || disabled) return;
    const next = Array.from(field.childNodes, descriptionText).join("").trim();
    if (next.length <= 4000) onChange(next);
    else field.innerHTML = sanitizeRichText(value);
  }

  return (
    <div
      ref={editor}
      role="textbox"
      aria-label={label}
      aria-multiline="true"
      aria-disabled={disabled}
      contentEditable={!disabled}
      onInput={event => { if (!(event.nativeEvent as InputEvent).isComposing) sync(); }}
      onCompositionEnd={sync}
      onPaste={event => {
        event.preventDefault();
        if (!disabled) document.execCommand("insertText", false, event.clipboardData.getData("text/plain"));
      }}
      onDrop={event => event.preventDefault()}
      className={`rich-text-content min-h-28 w-full whitespace-pre-wrap break-words rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm leading-relaxed text-slate-800 outline-none focus:ring-2 focus:ring-[#00A9C6]/30 ${className}`}
    />
  );
}
