"use client";

interface NameInputProps {
  value: string;
  onChange: (next: string) => void;
  error: string | null;
}

export function NameInput({ value, onChange, error }: NameInputProps) {
  return (
    <div className="text-left">
      <label
        htmlFor="pilot-display-name"
        className="block text-sm font-semibold text-slate-100 mb-1.5"
      >
        Pilot Callsign (2–16 characters)
      </label>
      <input
        id="pilot-display-name"
        name="displayName"
        type="text"
        maxLength={16}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Enter display name"
        aria-invalid={error ? "true" : "false"}
        aria-describedby={error ? "pilot-name-error" : undefined}
        className="w-full rounded-xl border border-slate-600 bg-space-950 px-4 py-2.5 text-base text-white placeholder-slate-400 focus:border-cyan-400 focus:outline-none"
      />
      {error && (
        <p id="pilot-name-error" role="alert" className="mt-1.5 text-sm font-medium text-rose-300">
          {error}
        </p>
      )}
    </div>
  );
}
