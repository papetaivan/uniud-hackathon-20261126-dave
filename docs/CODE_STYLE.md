# Code style

Keep the code consistent with the existing TypeScript codebase. Prefer clear, direct code over clever shorthand or unnecessary abstractions.

## Allman braces

Put the opening brace of a block on its own line (Allman style). For an `if` branch with a single statement, omit the braces and put the statement on the next line, indented one level:

```ts
function getStatus(value: string): string
{
	if (value.length === 0)
		return "empty";

	return value;
}

items.map((item) =>
{
	return item.name;
});
```

Use braces when an `if` branch has multiple statements. Keep `else` on the same line as the preceding closing brace, and keep `catch` on the same line as the preceding closing brace:

```ts
if (valid)
{
	processValue();
	recordSuccess();
}
else
{
	showError();
	recordFailure();
}
```

This rule is for statement blocks. Object literals, destructuring, and JSX keep the formatting that makes their structure easiest to read; do not add line breaks around their braces just to apply Allman mechanically.

Do not remove braces from a single-statement branch when doing so could change which `if` an `else` belongs to.

## TypeScript and React

- Use tabs for indentation, matching the existing source files.
- Use explicit types for API request and response data; avoid `any` when a concrete type is practical.
- Keep React components focused on rendering and user interaction. Put API calls and domain rules in their existing modules.
- Use trailing commas and line breaks where they make multi-line arguments or data structures easier to scan.
- Keep names descriptive and follow the existing naming conventions in the surrounding module.
