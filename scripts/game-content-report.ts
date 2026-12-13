// Prints the content check report: npm run game:content
import { checkContent } from "../lib/game/content/check";

const { errors, warnings, stats } = checkContent();
const byRule = (list: typeof errors) => {
  const groups = new Map<string, string[]>();
  for (const i of list) groups.set(i.rule, [...(groups.get(i.rule) ?? []), `  ${i.where}: ${i.detail}`]);
  return [...groups].map(([rule, lines]) => `[${rule}] ${lines.length}\n${lines.join("\n")}`).join("\n\n");
};

console.log("Stats:", stats);
console.log(`\nERRORS (${errors.length})\n${byRule(errors) || "  none"}`);
console.log(`\nWARNINGS (${warnings.length})\n${byRule(warnings) || "  none"}`);
process.exit(errors.length ? 1 : 0);
