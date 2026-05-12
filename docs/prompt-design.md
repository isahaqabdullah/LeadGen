# Prompt Design

Prompt files live in `prompts/` and are synced into `PromptVersion` by checksum and version.

## Prompt set

- `research.md`: summarization from facts only.
- `pain-inference.md`: evidence-backed pain hypotheses with explicit uncertainty.
- `angle-generation.md`: 2-3 outreach angles anchored in evidence.
- `angle-selection.md`: choose the strongest angle.
- `draft-generation.md`: sharp, concise outbound draft with anti-slop constraints.
- `validation-rewrite.md`: score, flag, and tighten the draft.

## Pipeline

1. Research summary
2. Pain inference
3. Angle generation
4. Angle selection
5. Draft generation
6. Validation and rewrite

Every stage returns structured JSON and records the prompt version used.

## Writing constraints

- No fake familiarity.
- No unsupported compliments.
- No banned phrases like “hope you’re doing well”, “revolutionize”, “cutting-edge”, or “just following up”.
- Default target: 60-120 words.
- Must show why this person, why now, and why this offer.
