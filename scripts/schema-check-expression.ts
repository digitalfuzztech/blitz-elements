// Canonicalize the comparison/boolean CHECK syntax used by this repository.
// Preserve literal bytes and grouping, allowing formatting, redundant parentheses
// and engine De Morgan rewrites. This compares our known CHECK syntax, never evaluates SQL.
export function canonicalCheck(input: string) {
  const tokens = [
    ...input.matchAll(/'(?:''|\\.|[^'])*'|`[^`]+`|\w+|<>|!=|[^\s]/g),
  ].map(([token]) =>
    token.startsWith("'")
      ? token
      : token.startsWith("`")
        ? token.slice(1, -1).toLowerCase()
        : token === "!="
          ? "<>"
          : token.toLowerCase(),
  );
  type Expression = string | [string, ...Expression[]];
  function parse(parts: string[]): Expression {
    // Remove an enclosing pair only if it spans the entire expression.
    while (parts[0] === "(" && parts.at(-1) === ")") {
      let depth = 0,
        enclosed = true;
      for (let i = 0; i < parts.length - 1; i++) {
        if (parts[i] === "(") depth++;
        if (parts[i] === ")") depth--;
        if (depth === 0) {
          enclosed = false;
          break;
        }
      }
      if (!enclosed) break;
      parts = parts.slice(1, -1);
    }
    for (const operators of [["or"], ["and"], ["=", "<>"]]) {
      let depth = 0;
      for (let i = 0; i < parts.length; i++) {
        if (parts[i] === "(") depth++;
        if (parts[i] === ")") depth--;
        if (depth === 0 && operators.includes(parts[i]!)) {
          const operator = parts[i]!;
          const left = parse(parts.slice(0, i)),
            right = parse(parts.slice(i + 1));
          if (operator === "or" || operator === "and") {
            const flatten = (value: Expression): Expression[] =>
              Array.isArray(value) && value[0] === operator
                ? value.slice(1)
                : [value];
            return [operator, ...flatten(left), ...flatten(right)];
          }
          return [operator, left, right];
        }
      }
    }
    if (parts[0] === "not" || parts[0] === "!")
      return ["not", parse(parts.slice(1))];
    return parts.join(" ");
  }
  function normalize(value: Expression, negated = false): Expression {
    if (typeof value === "string") {
      if (!negated) return value;
      if (value.endsWith(" is not null"))
        return value.slice(0, -" is not null".length) + " is null";
      if (value.endsWith(" is null"))
        return value.slice(0, -" is null".length) + " is not null";
      return ["not", value];
    }
    const [operator, ...children] = value;
    if (operator === "not") return normalize(children[0]!, !negated);
    if (operator === "and" || operator === "or")
      return [
        negated ? (operator === "and" ? "or" : "and") : operator,
        ...children.map((child) => normalize(child, negated)),
      ];
    const result: Expression = [
      operator,
      ...children.map((child) => normalize(child)),
    ];
    if (!negated) return result;
    if (operator === "=" || operator === "<>")
      return [operator === "=" ? "<>" : "=", ...result.slice(1)];
    return ["not", result];
  }
  return JSON.stringify(normalize(parse(tokens)));
}
