type SourceQuoteProps = {
  quote?: string;
  timestamp?: string;
};

export function SourceQuote({ quote, timestamp }: SourceQuoteProps) {
  if (!quote || quote === "não informado") return null;

  return (
    <p className="source-quote">
      {timestamp ? <span>{timestamp}</span> : null}
      “{quote}”
    </p>
  );
}
