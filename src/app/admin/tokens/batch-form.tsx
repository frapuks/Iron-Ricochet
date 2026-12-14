"use client";

import { useState, useTransition } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useForm, useWatch } from "react-hook-form";
import { SubmitHint } from "@/components/submit-hint";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { batchInputSchema, isBatchErrorKey, type BatchData, type BatchInput } from "@/lib/batch-input";
import { createBatchAction } from "./actions";

export function BatchForm() {
  const t = useTranslations();
  const [pending, startTransition] = useTransition();
  const [status, setStatus] = useState<"idle" | "created" | "error">("idle");
  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors, isValid },
  } = useForm<BatchInput, unknown, BatchData>({
    resolver: zodResolver(batchInputSchema),
    mode: "onChange",
    defaultValues: { name: "", quantity: "" as unknown as number },
  });

  // Hint under the disabled button: says what is missing (first failing field).
  const values = useWatch({ control });
  const parsed = batchInputSchema.safeParse(values);
  const firstIssue = parsed.success ? undefined : parsed.error.issues[0].message;
  const hint = firstIssue && isBatchErrorKey(firstIssue) ? t(firstIssue) : "";
  const clearStatus = () => setStatus("idle");

  const onSubmit = handleSubmit((data) => {
    setStatus("idle");
    startTransition(async () => {
      try {
        const result = await createBatchAction(data);
        if (result.ok) {
          reset();
          setStatus("created");
        } else {
          setStatus("error");
        }
      } catch {
        setStatus("error");
      }
    });
  });

  return (
    <Card>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <h2 className="font-serif text-[26px] font-normal">{t("admin.batch.formTitle")}</h2>
        <div className="flex flex-col gap-2">
          <Label htmlFor="batch-name">{t("admin.batch.name")}</Label>
          <Input id="batch-name" autoComplete="off" maxLength={80} aria-invalid={Boolean(errors.name)} aria-describedby="batch-hint" {...register("name", { onChange: clearStatus })} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="batch-quantity">{t("admin.batch.quantity")}</Label>
          <Input
            id="batch-quantity"
            type="number"
            inputMode="numeric"
            min={1}
            max={1000}
            aria-invalid={Boolean(errors.quantity)}
            aria-describedby="batch-hint"
            {...register("quantity", { onChange: clearStatus })}
          />
        </div>
        <Button type="submit" disabled={!isValid || pending}>
          {pending ? t("admin.batch.submitting") : t("admin.batch.submit")}
        </Button>
        <SubmitHint id="batch-hint">{hint}</SubmitHint>
        <p role="status" className="min-h-5 text-center text-sm text-ink-muted">
          {status === "created" ? t("admin.batch.created") : status === "error" ? t("admin.batch.error") : ""}
        </p>
      </form>
    </Card>
  );
}
