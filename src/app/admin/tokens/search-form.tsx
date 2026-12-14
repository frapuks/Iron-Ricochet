"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** A GET search form: the page reads the value from the query string. */
export function SearchForm({
  action,
  name,
  label,
  placeholder,
  submit,
  defaultValue = "",
}: {
  action: string;
  name: string;
  label: string;
  placeholder: string;
  submit: string;
  defaultValue?: string;
}) {
  const [value, setValue] = useState(defaultValue);
  return (
    <form action={action} method="get" className="flex flex-col gap-2">
      <Label htmlFor={`search-${name}`} className="font-serif text-[26px] font-normal">
        {label}
      </Label>
      <div className="flex gap-2">
        <Input
          id={`search-${name}`}
          name={name}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={placeholder}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
        />
        <Button type="submit" disabled={value.trim().length === 0}>
          {submit}
        </Button>
      </div>
    </form>
  );
}
