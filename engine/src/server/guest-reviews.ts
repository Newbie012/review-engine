import { RequestError } from "octokit";
import { GUEST_REVIEWS } from "../settings/paths.ts";
import type { GuestLimits } from "../settings/guests.ts";
import type { HomeRepository } from "./home-repository.ts";

const QUIET_TIME = 2 * 60 * 1000;
const ONE_HOUR = 60 * 60 * 1000;
const ONE_DAY = 24 * ONE_HOUR;
const KEPT = 90 * ONE_DAY;
const MOST_TRIES = 8;
const LONGEST_PAUSE = 300;

type GuestPull = { repository: string; number: number; guest: number };

type GuestReview = GuestPull & { at: string };

type Request = { pull: GuestPull; pushedAt: number; limits: GuestLimits };

type Change<T> = { reviews: GuestReview[] | null; result: T };

type Place = GuestReview | "covered" | "limited";

export class GuestReviews {
  private readonly home: HomeRepository;

  constructor(home: HomeRepository) {
    this.home = home;
  }

  takePlace({ pull, pushedAt, limits }: Request): Promise<Place> {
    return this.change<Place>((reviews) => {
      const now = Date.now();
      const ofPull = reviews.filter((review) => isSamePull(review, pull));

      if (ofPull.some(({ at }) => Date.parse(at) > pushedAt - QUIET_TIME)) {
        return { reviews: null, result: "covered" };
      }

      const lastDay = reviews.filter(({ at }) => Date.parse(at) > now - ONE_DAY);
      const lastHour = reviews.filter(({ at }) => Date.parse(at) > now - ONE_HOUR);
      const byGuest = lastHour.filter(({ guest }) => guest === pull.guest);

      const isFull =
        ofPull.length >= limits.perPull ||
        byGuest.length >= limits.perHourEach ||
        lastHour.length >= limits.perHour ||
        lastDay.length >= limits.perDay;

      if (isFull) {
        return { reviews: null, result: "limited" };
      }

      const place = { ...pull, at: new Date(now).toISOString() };
      const kept = reviews.filter(({ at }) => Date.parse(at) > now - KEPT);
      return { reviews: [...kept, place], result: place };
    });
  }

  async giveBack(place: GuestReview) {
    await this.change((reviews) => ({
      reviews: reviews.filter((review) => !isSamePull(review, place) || review.at !== place.at),
      result: undefined,
    }));
  }

  private async change<T>(change: (reviews: GuestReview[]) => Change<T>): Promise<T> {
    for (let tries = 1; ; tries += 1) {
      const { text, sha } = await this.home.readFile(GUEST_REVIEWS);
      const { reviews, result } = change(text === "" ? [] : JSON.parse(text));

      if (reviews === null) {
        return result;
      }

      try {
        await this.home.saveFile({
          path: GUEST_REVIEWS,
          message: "Count the reviews of guests",
          text: `${JSON.stringify(reviews, null, 2)}\n`,
          sha,
        });

        return result;
      } catch (error) {
        if (!isConflict(error) || tries === MOST_TRIES) {
          throw error;
        }
      }

      await new Promise((resolve) => setTimeout(resolve, Math.random() * LONGEST_PAUSE));
    }
  }
}

function isSamePull(one: GuestPull, other: GuestPull): boolean {
  return one.repository === other.repository && one.number === other.number;
}

function isConflict(error: unknown): boolean {
  return error instanceof RequestError && (error.status === 409 || error.status === 422);
}
