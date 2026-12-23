"use client";

import { User } from "lucide-react";
import { ListSelect } from "./ListSelect";

/** The sale's seller. */
export function SellerSelect({
  value,
  onChange,
  defaultName,
  employees = [],
  large,
  tone,
  initials,
}: {
  value: string;
  onChange: (id: string) => void;
  /** Shown while no seller is picked: the account's owner. */
  defaultName: string;
  employees?: { id: string; name: string }[];
  large?: boolean;
  tone: (id: string) => string;
  initials: (name: string) => string;
}) {
  const options = [{ id: "", name: defaultName }, ...employees].map((person) => ({
    ...person,
    lead: (
      <span className={`av av-xs ${person.id ? tone(person.id) : "av-6"}`} aria-hidden="true">
        {initials(person.name)}
      </span>
    ),
  }));
  return (
    <ListSelect
      value={value}
      onChange={onChange}
      options={options}
      icon={User}
      label="Sotuvchi:"
      ariaLabel="Sotuvchi"
      large={large}
    />
  );
}
