import { scopeOf } from '../compile';
import { motionModel } from '../compile/motion';
import type { Motion, PlotDocument, PlotError } from '../language/types';
import { formatValue } from '../live';
import type { Failure } from './solve';

const allowedDrift = 1e-3;
const samples = 24;

/** What is wrong with the motions of a document at these values: rules that cannot be followed, and quantities that should have stayed the same. */
export function motionProblems(document: PlotDocument, values: Record<string, number> = {}): PlotError[] {
  const motions = document.statements.filter((statement): statement is Motion => statement.type === 'motion');
  if (!motions.length) return [];
  const scope = scopeOf(document, values);
  return motions.flatMap((motion): PlotError[] => {
    const model = motionModel(motion, scope), solution = model.solution(scope.parameters);
    if (solution.failure) return [{ line: motion.line, message: failureText(solution.failure, motion.variable) }];
    if (!motion.keeps.length) return [];
    /* A collision may take energy away, so a kept quantity is compared only between two events. */
    const ends = [solution.from, ...solution.breaks, solution.end], found = new Map<number, PlotError>();
    for (let i = 0; i + 1 < ends.length; i++) {
      const [start, stop] = [ends[i], ends[i + 1]], span = stop - start;
      if (!(span > 1e-9 * (solution.to - solution.from))) continue;
      const times = Array.from({ length: samples + 1 }, (_, k) => start + span * Math.min(k / samples, 1 - 1e-9));
      model.kept(scope.parameters, times).forEach(({ values: kept, scale }, index) => {
        if (found.has(index)) return;
        const at = kept.findIndex(value => !(Math.abs(value - kept[0]) <= allowedDrift * scale));
        if (at < 0) return;
        const { variable } = motion;
        found.set(index, { line: motion.keeps[index].line, message: `This should stay the same but goes from ${formatValue(kept[0])} at ${variable} = ${formatValue(start)} to ${formatValue(kept[at])} at ${variable} = ${formatValue(times[at])}. Check the signs and factors of the rules; if something really takes it away (friction), remove this keep` });
      });
    }
    return [...found.values()];
  });
}

function failureText(failure: Failure, variable: string): string {
  if (failure.kind === 'start') return 'This motion cannot start: a start value or a rule is not a number there. Check for division by zero and names without a value';
  const at = `${variable} = ${formatValue(failure.at)}`;
  switch (failure.kind) {
    case 'infinite': return `This motion runs off to infinity near ${at}, so nothing is shown after that. Check the signs of the rules, or end the clock before it`;
    case 'steps': return `This motion changes too fast to follow past ${at}. If a rule flips with the sign of a speed (friction), end that part with when … then stop`;
    case 'events': return `A when line happens over and over near ${at}. Its change must move the motion away from the condition`;
  }
}
