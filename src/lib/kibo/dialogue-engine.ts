import type { CompanionProfile } from "@/db/schema";
import { getTimeOfDayBucket } from "./constants";
import type { LearningIntelligenceReport } from "./learning-intelligence";
import { extractPersonality } from "./personality";

export type DialogueTrigger =
  | "greeting"
  | "study_start"
  | "study_complete"
  | "inactivity_gentle"
  | "streak_milestone"
  | "treat_fed"
  | "pet_interaction"
  | "play_interaction"
  | "sleep"
  | "wake"
  | "mission_complete"
  | "goal_complete"
  | "game_complete"
  | "neglected_subject"
  | "consistency_shift"
  | "room_interaction"
  | "chat_next_study"
  | "chat_weekly_review"
  | "chat_encourage"
  | "chat_room"
  | "boss_win"
  | "boss_loss";

export interface DialogueContext {
  profile: CompanionProfile;
  intelligence: LearningIntelligenceReport;
  trigger: DialogueTrigger;
  subjectName?: string;
  durationMinutes?: number;
  treatName?: string;
  gameName?: string;
  gameScore?: number;
  missionTitle?: string;
  goalTitle?: string;
  roomElement?: string;
  now?: Date;
}

export interface DialogueResponse {
  id: string;
  text: string;
  moodLabel: string;
  trigger: DialogueTrigger;
  nextRecentIds: string[];
}

interface DialogueCandidate {
  id: string;
  moodLabel: string;
  build: () => string;
}

export function generateKiboDialogue(ctx: DialogueContext): DialogueResponse {
  const now = ctx.now ?? new Date();
  const { profile, intelligence } = ctx;
  const personality = extractPersonality(profile);
  const name = profile.nickname?.trim() ? profile.nickname.trim() : null;
  const nameComma = name ? `, ${name}` : "";
  const timeBucket = getTimeOfDayBucket(
    now,
    profile.environmentState?.timeOverride ?? "auto"
  );

  const candidates: DialogueCandidate[] = [];

  if (profile.isSleeping && ctx.trigger !== "wake") {
    candidates.push(
      {
        id: "sleep-soft-1",
        moodLabel: "Dreaming",
        build: () =>
          `Zzz... dreaming of warm notebooks and quiet starlight${nameComma}. Wake me whenever you're ready to learn.`,
      },
      {
        id: "sleep-soft-2",
        moodLabel: "Resting",
        build: () =>
          `Mmm... recharging my energy under the lamp glow. Take your time${nameComma}, I'll be right here.`,
      }
    );
  } else {
    switch (ctx.trigger) {
      case "study_start": {
        const subj = ctx.subjectName || "your studies";
        const mins = ctx.durationMinutes || 25;
        candidates.push(
          {
            id: "study-start-1",
            moodLabel: "Focused",
            build: () =>
              `Desk lamp on, mind calm. Let's dive into ${subj} for ${mins} minutes${nameComma}!`,
          },
          {
            id: "study-start-2",
            moodLabel: "Attentive",
            build: () =>
              `I'm settling beside my notebook for ${mins} minutes of ${subj}. One clear step at a time.`,
          },
          {
            id: `study-start-trait-${personality.dominantTrait}`,
            moodLabel: personality.archetype.title,
            build: () => {
              if (personality.dominantTrait === "curiosity") {
                return `Ooh, ${subj}! I wonder what surprising connection we'll uncover in these next ${mins} minutes${nameComma}.`;
              }
              if (personality.dominantTrait === "discipline") {
                return `Clean focus block: ${mins} minutes of ${subj}. Steady pacing beats rushing every time.`;
              }
              if (personality.dominantTrait === "playfulness") {
                return `Ready, set, discover! Let's make these ${mins} minutes of ${subj} genuinely enjoyable${nameComma}.`;
              }
              return `You've got this${nameComma}. I'll keep watch over the sanctuary while you focus on ${subj}.`;
            },
          }
        );
        break;
      }

      case "study_complete": {
        const subj = ctx.subjectName || "that topic";
        const mins = ctx.durationMinutes || 20;
        candidates.push(
          {
            id: "study-done-1",
            moodLabel: "Proud",
            build: () =>
              `That was ${mins} solid minutes of ${subj}${nameComma}! Every focused block leaves a real trace in your memory.`,
          },
          {
            id: "study-done-2",
            moodLabel: "Energized",
            build: () =>
              `Nicely wrapped up! Your ${subj} session moved your weekly total to ${intelligence.weeklyMinutes} minutes.`,
          },
          {
            id: "study-done-streak",
            moodLabel: "Encouraging",
            build: () =>
              profile.currentStreak >= 2
                ? `That keeps your ${profile.currentStreak}-day rhythm glowing${nameComma}! How did ${subj} feel today?`
                : `You showed up for ${subj} and finished strong${nameComma}. Maybe treat yourself—or me—to a quick breather!`,
          }
        );
        break;
      }

      case "inactivity_gentle": {
        const days = intelligence.daysSinceLastSession ?? 2;
        const rec = intelligence.recommendations[0];
        candidates.push(
          {
            id: "inactivity-gentle-1",
            moodLabel: "Warm Welcome",
            build: () =>
              `It's really good to see you${nameComma}. No pressure at all about the past ${days} days—even 10 calm minutes today is a wonderful fresh start.`,
          },
          {
            id: "inactivity-gentle-2",
            moodLabel: "Supportive",
            build: () =>
              rec
                ? `Welcome back${nameComma}! Whenever you feel like easing in, "${rec.title}" is waiting gently for you.`
                : `Life gets busy, and rest matters too${nameComma}. Pick up right where you feel comfortable.`,
          }
        );
        break;
      }

      case "streak_milestone": {
        candidates.push(
          {
            id: "streak-milestone-1",
            moodLabel: "Celebrating",
            build: () =>
              `${profile.currentStreak} days of showing up${nameComma}! Consistency isn't about perfection—it's built from moments just like this.`,
          },
          {
            id: "streak-milestone-2",
            moodLabel: "Inspired",
            build: () =>
              `Look at that ${profile.currentStreak}-day streak! Our study sanctuary feels brighter with every day we share.`,
          }
        );
        break;
      }

      case "treat_fed": {
        const treat = ctx.treatName || "snack";
        candidates.push(
          {
            id: "treat-1",
            moodLabel: "Delighted",
            build: () =>
              `Mmph! That ${treat} tasted amazing${nameComma}! My focus antennae just perked right back up.`,
          },
          {
            id: "treat-2",
            moodLabel: "Cozy",
            build: () =>
              `Thank you for the ${treat}${nameComma}. Good fuel makes tricky ideas much friendlier!`,
          },
          {
            id: "treat-3",
            moodLabel: "Grateful",
            build: () =>
              `Warm ${treat} acquired! Energy at ${profile.energy}% and spirits soaring.`,
          }
        );
        break;
      }

      case "pet_interaction": {
        candidates.push(
          {
            id: "pet-1",
            moodLabel: "Affectionate",
            build: () =>
              `Hehe, that gentle head pat made my whole evening${nameComma}. Ready whenever you are!`,
          },
          {
            id: "pet-2",
            moodLabel: "Content",
            build: () =>
              `Purring softly by the study lamp. Having you here makes learning feel safe and calm.`,
          },
          {
            id: "pet-3",
            moodLabel: "Cheerful",
            build: () =>
              `As your ${personality.archetype.title}, I officially certify that pat as top-tier encouragement!`,
          }
        );
        break;
      }

      case "play_interaction": {
        candidates.push(
          {
            id: "play-1",
            moodLabel: "Playful",
            build: () =>
              `Zoom! Nothing clears mental cobwebs faster than a quick play break${nameComma}.`,
          },
          {
            id: "play-2",
            moodLabel: "Lively",
            build: () =>
              `Caught it! Want to try a cognitive puzzle in the Arcade next, or hop back into study?`,
          }
        );
        break;
      }

      case "sleep": {
        candidates.push(
          {
            id: "sleep-enter-1",
            moodLabel: "Sleepy",
            build: () =>
              `Tucking into the cushion now${nameComma}. Rest consolidates memories too—see you after a nap!`,
          },
          {
            id: "sleep-enter-2",
            moodLabel: "Peaceful",
            build: () =>
              `Dimming the lamp softly... goodnight for now${nameComma}. Wake me anytime.`,
          }
        );
        break;
      }

      case "wake": {
        candidates.push(
          {
            id: "wake-1",
            moodLabel: "Refreshed",
            build: () =>
              `*Big stretch!* Good ${timeBucket}${nameComma}! Energy is up to ${profile.energy}%—what are we curious about today?`,
          },
          {
            id: "wake-2",
            moodLabel: "Bright",
            build: () =>
              `Morning—or whatever cozy hour it is${nameComma}! My mind feels crisp and ready to explore alongside you.`,
          }
        );
        break;
      }

      case "mission_complete": {
        candidates.push(
          {
            id: "mission-1",
            moodLabel: "Triumphant",
            build: () =>
              `Daily mission complete${nameComma}: "${ctx.missionTitle || "Today's quest"}"! Small daily quests add up faster than you think.`,
          },
          {
            id: "mission-2",
            moodLabel: "Proud",
            build: () =>
              `Reward claimed and logged in my memory! Our sanctuary keeps growing stronger together.`,
          }
        );
        break;
      }

      case "goal_complete": {
        candidates.push(
          {
            id: "goal-done-1",
            moodLabel: "Celebratory",
            build: () =>
              `Milestone unlocked${nameComma}! Completing "${ctx.goalTitle || "your learning goal"}" proves your steady effort works.`,
          },
          {
            id: "goal-done-2",
            moodLabel: "Admiring",
            build: () =>
              `I saved "${ctx.goalTitle || "that goal"}" into my permanent milestone journal. Take a moment to feel proud!`,
          }
        );
        break;
      }

      case "game_complete": {
        candidates.push(
          {
            id: "game-done-1",
            moodLabel: "Sharp",
            build: () =>
              `${ctx.gameName || "That puzzle"} really exercised our pattern circuits${nameComma}! Score: ${ctx.gameScore ?? 0}.`,
          },
          {
            id: "game-done-2",
            moodLabel: "Playful",
            build: () =>
              `Brain warm-up complete! Playing ${ctx.gameName || "cognitive games"} keeps mental agility lively between study sessions.`,
          }
        );
        break;
      }

      case "room_interaction": {
        candidates.push(
          {
            id: "room-1",
            moodLabel: "Observant",
            build: () =>
              `I love when you tinker with the ${ctx.roomElement || "room"}${nameComma}—it makes our study corner feel genuinely ours.`,
          },
          {
            id: "room-2",
            moodLabel: "Cozy",
            build: () =>
              `Notice how the ${ctx.roomElement || "sanctuary"} shifts the mood? Little rituals help signal focus time.`,
          }
        );
        break;
      }

      case "chat_next_study": {
        const rec = intelligence.recommendations[0];
        candidates.push({
          id: "chat-next-1",
          moodLabel: "Thoughtful",
          build: () =>
            rec
              ? `Looking at your real study patterns${nameComma}, I suggest: ${rec.title}. ${rec.reason}`
              : `Pick whichever subject sparks the most curiosity today${nameComma}, even for a gentle 15-minute sprint!`,
        });
        break;
      }

      case "chat_weekly_review": {
        candidates.push({
          id: "chat-weekly-1",
          moodLabel: "Analytical",
          build: () =>
            intelligence.totalSessions === 0
              ? `We're at the starting line${nameComma}! Once you finish your first study block, I'll track your real weekly rhythm and subject balance here.`
              : `This week you've logged ${intelligence.weeklyMinutes} minutes across ${intelligence.weeklySessions} session${intelligence.weeklySessions === 1 ? "" : "s"} (${intelligence.activeDaysLast7} active days). ${intelligence.consistencyExplanation}`,
        });
        break;
      }

      case "chat_encourage": {
        candidates.push(
          {
            id: "chat-enc-1",
            moodLabel: "Supportive",
            build: () =>
              `You don't have to master everything tonight${nameComma}. Showing up honestly for 15 minutes is real progress.`,
          },
          {
            id: "chat-enc-2",
            moodLabel: "Warm",
            build: () =>
              `Remember how far you've come${nameComma}—Level ${profile.level}, ${profile.totalPointsEarned} points earned, and a growing ${personality.archetype.title} right beside you.`,
          }
        );
        break;
      }

      case "chat_room": {
        candidates.push({
          id: "chat-room-1",
          moodLabel: "Homey",
          build: () =>
            `Our ${profile.environmentState?.season ?? "spring"} sanctuary has ${profile.environmentState?.weather ?? "clear"} skies outside. Try clicking the lamp, window, plant, or bookshelf!`,
        });
        break;
      }

      case "boss_win": {
        candidates.push(
          {
            id: "boss-win-1",
            moodLabel: "Triumphant",
            build: () =>
              `The Guardian has fallen${nameComma}! Every correct answer was a real memory you built.`,
          },
          {
            id: "boss-win-2",
            moodLabel: "Proud",
            build: () =>
              `Victory! We've logged ${intelligence.weeklyMinutes} minutes this week, and that battle proves your recall is growing.`,
          }
        );
        break;
      }

      case "boss_loss": {
        // Never shame: losses are framed as practice with a clear next step.
        candidates.push(
          {
            id: "boss-loss-1",
            moodLabel: "Encouraging",
            build: () =>
              `Not this time${nameComma}, but every question taught us something. Try the simpler explanations, then come back stronger.`,
          },
          {
            id: "boss-loss-2",
            moodLabel: "Warm",
            build: () =>
              `Battles are practice, not verdicts${nameComma}. Let's revisit the tricky topics gently, with no pressure at all.`,
          }
        );
        break;
      }

      case "neglected_subject":
      case "consistency_shift":
      case "greeting":
      default: {
        const neglected = intelligence.neglectedSubjects[0];
        candidates.push(
          {
            id: `greet-${timeBucket}-1`,
            moodLabel: "Welcoming",
            build: () => {
              const greet =
                timeBucket === "morning"
                  ? "Good morning"
                  : timeBucket === "afternoon"
                  ? "Good afternoon"
                  : timeBucket === "evening"
                  ? "Good evening"
                  : "Quiet late-night hours";
              return `${greet}${nameComma}! Ready to explore gently today?`;
            },
          },
          {
            id: "greet-daily-personal",
            moodLabel: personality.archetype.title,
            build: () => {
              if (intelligence.totalSessions === 0) {
                return `Welcome to our study sanctuary${nameComma}! Whenever you're ready, start a quick focus timer or feed me a biscuit.`;
              }
              if (neglected) {
                return `Daily thought${nameComma}: ${neglected.subjectName} has been resting quietly (${neglected.daysSinceLastStudied ? `${neglected.daysSinceLastStudied}d ago` : "not logged yet"}). A short refresh could feel great!`;
              }
              return `You've logged ${intelligence.weeklyMinutes} real minutes this week${nameComma}. ${intelligence.consistencyExplanation}`;
            },
          },
          {
            id: "greet-consistency",
            moodLabel: "Insightful",
            build: () =>
              intelligence.consistencyTrend === "improving"
                ? `Your consistency is climbing this week${nameComma} (${intelligence.activeDaysLast7} active days)! I feel my ${personality.dominantTrait} growing alongside you.`
                : intelligence.daysSinceLastSession !== null &&
                  intelligence.daysSinceLastSession >= 3
                ? `Happy to see you back${nameComma}! Zero guilt—let's pick an easy, welcoming 15-minute focus goal if you feel up to it.`
                : `Today's daily missions are ready whenever you want a clear, bite-sized win${nameComma}.`,
          }
        );
        break;
      }
    }
  }

  const recentIds = Array.isArray(profile.recentDialogueIds)
    ? profile.recentDialogueIds
    : [];
  const unseen = candidates.filter((c) => !recentIds.includes(c.id));
  const pool = unseen.length > 0 ? unseen : candidates;
  const chosen = pool[Math.floor(Math.random() * pool.length)];

  const nextRecentIds = [
    chosen.id,
    ...recentIds.filter((id) => id !== chosen.id),
  ].slice(0, 12);

  return {
    id: chosen.id,
    text: chosen.build(),
    moodLabel: chosen.moodLabel,
    trigger: ctx.trigger,
    nextRecentIds,
  };
}
