# Features

Not every organization needs these, so each one is off until `features` in [app.json](set-up.md#appjson) names it:

```json
{ "features": ["guests"] }
```

Restart or deploy the server after a change. It doesn't start with a name that it doesn't know.

## `guests`

Reviews by themselves for people from outside whom you choose. They don't get an approval or a role, and don't have to set anything up.

- **Who:** admins add them by their GitHub username. The dashboard suggests people with an open PR from a fork, and then those with commits in the repositories. Someone with an approval can't be a guest too.
- **How long:** until the last day an admin chose, with that day included (in UTC). It's 90 days from now for a new guest, and can also have no end. After it, nothing starts for them anymore. They stay in the list, so you can choose a new last day.
- **What gets a review:** their own PRs from a fork into the default branch, when one opens, stops being a draft (also when a maintainer does that), or gets a push by them. It starts about two minutes later, so several pushes in a row get one review.
- **What they can't do:** start a review in another way, talk to the reviewer, open the dashboard, or teach it anything. You can still ask for a review of their PR yourself, and that doesn't count for the limits.

### Limits

A review counts when it starts, also when it's cancelled or fails. Over a limit, nothing happens on the PR, and the server's log says `limited`. The next push after that tries again.

| Limit      | What it counts          | First value |
| ---------- | ----------------------- | ----------- |
| `perPull`  | Reviews of one PR       | 3           |
| `perGuest` | Reviews for one guest   | 5 a day     |
| `together` | Reviews for all of them | 10 a day    |

The last two have a unit: `hour`, `day`, `week` or `month`. A week is the last 7 days and a month the last 30, not since Monday or the first. A guest can have a `limit` of their own instead of `perGuest`, but `together` still counts for everyone. A review counts for its PR for 90 days.

Each limit is a whole number from 1 to 1000. With anything else, or a unit that isn't one of these, it counts as used up, so nothing starts.

The server saves each start in `guest-reviews.json` in the home repository. The guests and the limits are in `settings.json`:

```json
{
  "guests": {
    "people": [
      {
        "login": "octocat",
        "id": 583231,
        "lastDay": "2027-03-31",
        "limit": { "count": 1, "unit": "week" }
      }
    ],
    "perGuest": { "count": 5, "unit": "day" }
  }
}
```

`id` is the number of the GitHub account, from `gh api users/octocat --jq .id`. It decides, so someone who takes over a username gets nothing.

### Before you turn it on

The review of a fork reads the memory of the repository and of the organization, and answers on the PR. With guests, nobody looks at the PR first. So don't use it when the memory has something that people outside shouldn't know.

### To turn it off

Remove the guests first. That works at once. Then take `guests` out of `features`.
