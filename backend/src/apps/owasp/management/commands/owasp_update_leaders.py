"""A command to match existing EntityMember leaders with GitHub Users."""

from django.contrib.contenttypes.models import ContentType
from django.core.management.base import BaseCommand
from rapidfuzz.fuzz import token_sort_ratio
from rapidfuzz.process import extractOne

from apps.github.models.user import User
from apps.owasp.models.chapter import Chapter
from apps.owasp.models.committee import Committee
from apps.owasp.models.entity_member import EntityMember
from apps.owasp.models.project import Project

ID_MIN_LENGTH = 2


class Command(BaseCommand):
    help = (
        "Matches existing EntityMember leaders with GitHub Users and updates their member field."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "model_name",
            type=str,
            choices=("chapter", "committee", "project"),
            help="Model to process: chapter, committee, project.",
        )
        parser.add_argument(
            "--threshold",
            type=int,
            default=75,
            help="Threshold for fuzzy matching (0-100)",
        )

    def handle(self, *_args, **kwargs):
        model_name = kwargs["model_name"].lower()
        threshold = max(0, min(kwargs["threshold"], 100))

        model_map = {
            "chapter": Chapter,
            "committee": Committee,
            "project": Project,
        }

        if model_name not in model_map:
            self.stdout.write(
                self.style.ERROR("Invalid model name! Choose from: chapter, committee, project")
            )
            return

        model_class = model_map[model_name]

        all_users = list(User.objects.values("id", "login", "name", "email"))
        valid_users = [u for u in all_users if self.is_valid_user(u["login"], u["name"])]

        self.process_entity_members(model_class, self.build_user_index(valid_users), threshold)

    def process_entity_members(self, model_class, user_index, threshold):
        """Process existing EntityMember records for the given model."""
        model_label = model_class.__name__.capitalize()
        self.stdout.write(f"Processing {model_label} EntityMember leaders")

        entity_type = ContentType.objects.get_for_model(model_class)
        unmatched_members = EntityMember.objects.filter(
            entity_type=entity_type, role=EntityMember.Role.LEADER, member__isnull=True
        ).select_related("entity_type")

        total_members = unmatched_members.count()
        if total_members == 0:
            self.stdout.write(self.style.NOTICE(f"No unmatched {model_label} leaders found."))
            return

        self.stdout.write(f"Found {total_members} unmatched {model_label} leaders")

        matched_count = 0
        unmatched_count = 0

        for entity_member in unmatched_members:
            best_match = self.find_best_user_match(
                entity_member.member_name, entity_member.member_email, user_index, threshold
            )

            if best_match:
                entity_member.member_id = best_match["id"]
                entity_member.save(update_fields=["member"])
                matched_count += 1
                self.stdout.write(
                    f"  ✓ Matched '{entity_member.member_name}' -> {best_match['login']}"
                )
            else:
                unmatched_count += 1
                self.stdout.write(
                    self.style.WARNING(f"  ✗ No match found for '{entity_member.member_name}'")
                )

        self.stdout.write(
            self.style.SUCCESS(
                f"Matched {matched_count} out of {total_members} {model_label} leaders"
            )
        )
        if unmatched_count > 0:
            self.stdout.write(self.style.WARNING(f"{unmatched_count} leaders remain unmatched"))

    def is_valid_user(self, login, name):
        """Check if GitHub user meets minimum requirements."""
        return len(login) >= ID_MIN_LENGTH and len(name or "") >= ID_MIN_LENGTH

    def build_user_index(self, users_list):
        """Build normalized exact-lookup dictionaries and fuzzy-scoring choice lists.

        Args:
            users_list: GitHub user dicts with id/login/name/email keys.

        Returns:
            dict: Index with `by_login`, `by_name`, and `by_email` lookup lists
            (insertion ordered) plus parallel `users`, `logins`, `names`, and
            `emails` lists (pre-lowered) for fuzzy scoring.

        """
        user_index = {
            "by_email": {},
            "by_login": {},
            "by_name": {},
            "emails": [],
            "logins": [],
            "names": [],
            "users": [],
        }

        for user in users_list:
            login_lower = user["login"].lower()
            name_lower = (user["name"] or "").lower()
            email_lower = (user["email"] or "").lower()

            user_index["users"].append(user)
            user_index["logins"].append(login_lower)
            user_index["names"].append(name_lower)
            user_index["emails"].append(email_lower)
            user_index["by_login"].setdefault(login_lower, []).append(user)
            if name_lower:
                user_index["by_name"].setdefault(name_lower, []).append(user)
            if email_lower:
                user_index["by_email"].setdefault(email_lower, []).append(user)

        return user_index

    def find_best_user_match(self, member_name, member_email, user_index, threshold):
        """Find the best matching GitHub user for an EntityMember."""
        if not member_name:
            return None

        member_name_lower = member_name.lower()
        member_email_lower = (member_email or "").lower()

        for matches in (
            user_index["by_login"].get(member_name_lower),
            user_index["by_name"].get(member_name_lower),
            user_index["by_email"].get(member_email_lower) if member_email_lower else None,
        ):
            if matches:
                return matches[0]

        field_queries = [
            (member_name_lower, user_index["logins"], 0),
            (member_name_lower, user_index["names"], 1),
        ]
        if member_email_lower:
            field_queries.append((member_email_lower, user_index["emails"], 2))

        fuzzy_matches = []
        for query, choices, priority in field_queries:
            result = extractOne(query, choices, scorer=token_sort_ratio, score_cutoff=threshold)
            if result is not None:
                _choice, score, choice_index = result
                fuzzy_matches.append((-score, priority, user_index["users"][choice_index]))

        if fuzzy_matches:
            fuzzy_matches.sort(key=lambda x: (x[0], x[1]))
            return fuzzy_matches[0][2]

        return None
