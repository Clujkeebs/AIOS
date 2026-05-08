const suspiciousPatterns = [
  [/rm\s+-rf|unlinkSync|rmdirSync|fs\.rm/i, 'Potential destructive filesystem deletion', 35],
  [/child_process|execSync|spawn\(/i, 'Shell execution capability', 25],
  [/fetch\(|axios\.|XMLHttpRequest|WebSocket/i, 'Outbound network capability', 15],
  [/process\.env|\.ssh|id_rsa|api[_-]?key/i, 'Possible secret access', 30],
  [/eval\(|new Function/i, 'Dynamic code execution', 30]
];

function validateSkill(source) {
  const findings = [];
  let score = 100;

  for (const [pattern, finding, penalty] of suspiciousPatterns) {
    if (pattern.test(source)) {
      findings.push(finding);
      score -= penalty;
    }
  }

  const verdict = score < 45 ? 'blocked' : score < 80 ? 'review' : 'approved';

  return {
    score: Math.max(0, score),
    verdict,
    findings: findings.length ? findings : ['No high-risk patterns detected']
  };
}

module.exports = { validateSkill };
