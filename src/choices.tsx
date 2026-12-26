import { tr } from "./i18n";
import React, { useState } from "react";
import { ArrowUp, Check } from "lucide-react";
import { motion } from "motion/react";
import "./choices.css";

export function Choices({
  body,
  active,
  disabled,
  submit,
}: {
  body: string;
  active: boolean;
  disabled: boolean;
  submit: (answer: string) => void;
}) {
  const { question, options, multiple } = JSON.parse(body) as {
    question: string;
    options: string[];
    multiple: boolean;
  };
  const [selected, select] = useState<string[]>([]);
  const [custom, write] = useState("");
  if (!active)
    return (
      <div className="choiceHistory">
        <strong>{question}</strong>
        <small>{options.join(" · ")}</small>
      </div>
    );
  const answer = [...selected, custom.trim()].filter(Boolean).join("; ");
  return (
    <motion.form
      className="choiceCard"
      initial={{ opacity: 0, y: 5 }}
      animate={{ opacity: 1, y: 0 }}
      onSubmit={(e) => {
        e.preventDefault();
        if (answer && !disabled)
          submit(
            answer.startsWith("/") ? tr("My choice is") + " " + answer : answer,
          );
      }}
    >
      <fieldset disabled={disabled}>
        <legend>{question}</legend>
        <small>
          {multiple ? tr("Select one or more options") : tr("Choose an option")}{" "}
          {tr("or write your answer")}
        </small>
        {options.map((option, i) => {
          const checked = selected.includes(option);
          return (
            <button
              type="button"
              aria-pressed={checked}
              key={option}
              onClick={() => {
                if (!multiple) write("");
                select(
                  checked
                    ? selected.filter((x) => x !== option)
                    : multiple
                      ? [...selected, option]
                      : [option],
                );
              }}
            >
              <span>{checked ? <Check /> : i + 1}</span>
              {option}
            </button>
          );
        })}
        <div>
          <input
            aria-label={tr("Custom answer")}
            maxLength={1000}
            placeholder={
              multiple && selected.length
                ? tr("Add a detail…")
                : tr("Another answer…")
            }
            value={custom}
            onChange={(e) => {
              write(e.target.value);
              if (!multiple) select([]);
            }}
          />
          <button
            className="dark"
            disabled={!answer}
            type="submit"
            aria-label={tr("Submit answer")}
          >
            {tr("Send")} <ArrowUp />
          </button>
        </div>
      </fieldset>
    </motion.form>
  );
}
