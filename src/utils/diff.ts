export interface DiffToken {
  char: string;
  status: 'match' | 'missing' | 'extra';
}

/**
 * Computes a character-level diff between the user's typed text and the expected string
 * using LCS so missing or mistyped characters are clearly highlighted.
 */
export function computeCharDiff(typed: string, expected: string): DiffToken[] {
  const a = typed.trim();
  const b = expected.trim();
  const m = a.length;
  const n = b.length;

  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    Array(n + 1).fill(0)
  );

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (a[i - 1].toLowerCase() === b[j - 1].toLowerCase()) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }

  const tokens: DiffToken[] = [];
  let i = m;
  let j = n;

  while (i > 0 || j > 0) {
    if (
      i > 0 &&
      j > 0 &&
      a[i - 1].toLowerCase() === b[j - 1].toLowerCase()
    ) {
      tokens.push({ char: b[j - 1], status: 'match' });
      i--;
      j--;
    } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
      tokens.push({ char: b[j - 1], status: 'missing' });
      j--;
    } else if (i > 0) {
      tokens.push({ char: a[i - 1], status: 'extra' });
      i--;
    }
  }

  return tokens.reverse();
}
