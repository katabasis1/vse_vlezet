---
name: game-design
source: "Dust workspace skill `game-design` (копия для репозитория). В Dust включать через skill_management__enable_skill с именем game-design."
---

# Game Design Framework

**Purpose:** Constraint system for evaluating and implementing game mechanics with focus on player experience over feature completion.

**Core principle:** Mechanics are code. Gameplay is the player's *experience* of that code. The goal is not to implement features, but to implement **Relevance**.

## Quick Reference: The 5-Component Filter

| Component | Core Question | Quick Check |
|-----------|---------------|-------------|
| **Clarity** | Can the player predict what will happen? | Telegraph exists before resolution |
| **Motivation** | Does the player care about the outcome? | Outcome affects persistent state |
| **Response** | Do player inputs matter? | Actions can be buffered/cancelled meaningfully |
| **Satisfaction** | Does success feel earned? | Multiple feedback channels fire (visual + audio minimum) |
| **Fit** | Does it match the game's identity? | Weight, timing, audio match entity type |

**Conflict priority:** Response > Clarity > Satisfaction > Fit > Motivation

## Operating Protocol

### 1. Before Implementation
1. Identify active domain(s) from `references/domain-guide.md`
2. Evaluate against the 5-Component Filter
3. Complete the State Machine Checklist if the feature involves player state changes
4. Check the Numbers Policy before proposing any values

### 2. Numbers Policy (Mandatory)
When proposing ANY numeric value choose ONE:
- **Option A — Source-backed:** cite a verifiable reference.
- **Option B — Starting value with test plan:** label "Starting value", include micro test plan, pass/fail metric, adjustment direction.
Never claim "industry standard" or "common practice" without a source.

### 3. Assumption Labeling
```
ASSUMPTION: [what you're assuming]
IMPACT: [why it matters to the design]
IF WRONG: [failure mode]
VALIDATE: [how to check quickly]
```

### 4. Research Triggers
Search before proposing when: claiming "best practice"; balance/economy benchmarks; accessibility; comparative references. If search unavailable, convert to "Assumption + Test Plan".

## State Machine Checklist
Entry conditions · Exit conditions · Interruptibility · Chained actions · Resource cost · Edge cases.

## Debugging Protocol
| Symptom | Check First |
|---|---|
| "I didn't know that would happen" | Clarity |
| "I don't care" | Motivation |
| "It feels laggy" | Response |
| "It feels weak" | Satisfaction (min 2 feedback channels) |
| "It doesn't fit" | Fit |
Do not tune numbers until Clarity and Response are verified as not the root cause.

## Playtest Requirements
New player test · Stress test · Skill test · Abuse test · Readability test.

## Red Flags
Undefined state transitions · unspecified multiplayer authority · economy without balance targets · undefined camera behavior · "one feature" that is really 3+ features.

## Definition of Done
- [ ] 5-Component Filter evaluated and documented
- [ ] State Machine Checklist completed (if applicable)
- [ ] Edge cases enumerated and handled
- [ ] Minimum 2 feedback channels for significant actions
- [ ] Playtest script written and smoke-tested
- [ ] Numbers justified per Numbers Policy

## Output Structure
1. Player Goal & Context 2. System Rules 3. 5-Component Evaluation 4. Risks & Abuse Cases 5. Playtest Scenarios 6. Tuning Priority

References: `references/5-component-rubric.md`, `references/domain-guide.md`, `references/templates.md`.
