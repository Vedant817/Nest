import io
import random
from unittest.mock import MagicMock, patch

import pytest
from django.contrib.contenttypes.models import ContentType
from django.core.management import call_command
from django.core.management.base import CommandError
from thefuzz import fuzz

from apps.owasp.management.commands.owasp_update_leaders import Command

COMMAND_PATH = "apps.owasp.management.commands.owasp_update_leaders"


class TestOwaspUpdateLeaders:
    """Test suite for the owasp_update_leaders management command."""

    @pytest.fixture
    def mock_users_data(self):
        return [
            {"id": 1, "login": "john.doe", "name": "John Doe", "email": "john@example.com"},
            {"id": 2, "login": "jane.doe", "name": "Jane Doe", "email": "jane@example.com"},
            {"id": 3, "login": "peter_jones", "name": "Peter Jones", "email": "peter@example.com"},
            {"id": 4, "login": "a", "name": "B", "email": "a@example.com"},
        ]

    def _create_mock_entity_member(self, pk, member_name, member_email="", member_id=None):
        mock_member = MagicMock()
        mock_member.pk = pk
        mock_member.member_name = member_name
        mock_member.member_email = member_email
        mock_member.member_id = member_id
        mock_member.save = MagicMock()
        return mock_member

    @patch(f"{COMMAND_PATH}.EntityMember")
    @patch(f"{COMMAND_PATH}.ContentType")
    @patch(f"{COMMAND_PATH}.Chapter")
    @patch(f"{COMMAND_PATH}.User")
    def test_command_updates_members_with_correct_matches(
        self,
        mock_user,
        mock_chapter,
        mock_ct,
        mock_em,
        mock_users_data,
    ):
        active_users = [u for u in mock_users_data if u["id"] != 4]
        mock_user.objects.values.return_value = active_users

        mock_chapter.__name__ = "Chapter"
        mock_ct.objects.get_for_model.return_value = MagicMock(spec=ContentType)

        # Mock EntityMember records that need matching
        mock_members = [
            self._create_mock_entity_member(1, "jane.doe", "jane@example.com"),
            self._create_mock_entity_member(2, "john.doe", "john@example.com"),
            self._create_mock_entity_member(3, "peter_jones", "peter@example.com"),
        ]

        # Create a proper mock queryset
        mock_queryset = MagicMock()
        mock_queryset.count.return_value = 3
        mock_queryset.__iter__ = lambda self: iter(mock_members)  # noqa: ARG005
        mock_queryset.select_related.return_value = mock_queryset
        mock_em.objects.filter.return_value = mock_queryset

        out = io.StringIO()
        call_command("owasp_update_leaders", "chapter", stdout=out)

        # Verify EntityMember filter was called correctly
        mock_em.objects.filter.assert_called_once()
        filter_call = mock_em.objects.filter.call_args
        assert filter_call[1]["entity_type"] == mock_ct.objects.get_for_model.return_value
        assert filter_call[1]["role"] == mock_em.Role.LEADER
        assert filter_call[1]["member__isnull"]

        # Verify all members were matched and saved
        mock_members[0].save.assert_called_once()
        mock_members[1].save.assert_called_once()
        mock_members[2].save.assert_called_once()

        # Verify correct member_id assignments
        assert mock_members[0].member_id == 2  # jane.doe
        assert mock_members[1].member_id == 1  # john.doe
        assert mock_members[2].member_id == 3  # peter_jones

        assert "Matched 3 out of 3 Chapter leaders" in out.getvalue()

    @patch(f"{COMMAND_PATH}.EntityMember")
    @patch(f"{COMMAND_PATH}.ContentType")
    @patch(f"{COMMAND_PATH}.Chapter")
    @patch(f"{COMMAND_PATH}.User")
    def test_fuzzy_match_below_threshold(
        self, mock_user, mock_chapter, mock_ct, mock_em, mock_users_data
    ):
        mock_user.objects.values.return_value = mock_users_data
        mock_chapter.__name__ = "Chapter"
        mock_ct.objects.get_for_model.return_value = MagicMock(spec=ContentType)

        # Mock EntityMember with name that won't match above threshold
        mock_members = [
            self._create_mock_entity_member(1, "Jone Doe", "jone@example.com"),
        ]

        # Create a proper mock queryset
        mock_queryset = MagicMock()
        mock_queryset.count.return_value = 1
        mock_queryset.__iter__ = lambda self: iter(mock_members)  # noqa: ARG005
        mock_queryset.select_related.return_value = mock_queryset
        mock_em.objects.filter.return_value = mock_queryset

        out = io.StringIO()
        call_command("owasp_update_leaders", "chapter", "--threshold=95", stdout=out)

        # Verify no matches were made
        mock_members[0].save.assert_not_called()
        assert "No match found for 'Jone Doe'" in out.getvalue()
        assert "1 leaders remain unmatched" in out.getvalue()

    @patch(f"{COMMAND_PATH}.EntityMember")
    @patch(f"{COMMAND_PATH}.ContentType")
    @patch(f"{COMMAND_PATH}.User")
    @patch(f"{COMMAND_PATH}.Chapter")
    def test_no_unmatched_members_found(
        self, mock_chapter, mock_user, mock_ct, mock_em, mock_users_data
    ):
        mock_user.objects.values.return_value = mock_users_data
        mock_chapter.__name__ = "Chapter"
        mock_ct.objects.get_for_model.return_value = MagicMock(spec=ContentType)

        # Mock empty EntityMember queryset
        mock_queryset = MagicMock()
        mock_queryset.count.return_value = 0
        mock_queryset.__iter__ = lambda self: iter([])  # noqa: ARG005
        mock_queryset.select_related.return_value = mock_queryset
        mock_em.objects.filter.return_value = mock_queryset

        out = io.StringIO()
        call_command("owasp_update_leaders", "chapter", stdout=out)

        assert "No unmatched Chapter leaders found." in out.getvalue()

    @patch(f"{COMMAND_PATH}.extractOne")
    @patch(f"{COMMAND_PATH}.EntityMember")
    @patch(f"{COMMAND_PATH}.ContentType")
    @patch(f"{COMMAND_PATH}.User")
    @patch(f"{COMMAND_PATH}.Chapter")
    def test_exact_match_is_preferred_over_fuzzy(
        self, mock_chapter, mock_user, mock_ct, mock_em, mock_extract_one, mock_users_data
    ):
        mock_user.objects.values.return_value = mock_users_data
        mock_chapter.__name__ = "Chapter"
        mock_ct.objects.get_for_model.return_value = MagicMock(spec=ContentType)

        # Mock EntityMember with exact match
        mock_members = [
            self._create_mock_entity_member(1, "john.doe", "john@example.com"),
        ]

        # Create a proper mock queryset
        mock_queryset = MagicMock()
        mock_queryset.count.return_value = 1
        mock_queryset.__iter__ = lambda self: iter(mock_members)  # noqa: ARG005
        mock_queryset.select_related.return_value = mock_queryset
        mock_em.objects.filter.return_value = mock_queryset

        out = io.StringIO()
        call_command("owasp_update_leaders", "chapter", stdout=out)

        # Verify exact match was used (fuzzy matching should not be called)
        mock_extract_one.assert_not_called()

        # Verify member was matched and saved
        mock_members[0].save.assert_called_once()
        assert mock_members[0].member_id == 1  # john.doe
        assert "Matched 1 out of 1 Chapter leaders" in out.getvalue()

    @patch(f"{COMMAND_PATH}.EntityMember")
    @patch(f"{COMMAND_PATH}.ContentType")
    @patch(f"{COMMAND_PATH}.Chapter")
    def test_invalid_model_name(self, mock_chapter, mock_ct, mock_em):
        """Test that an invalid model name raises a CommandError."""
        with pytest.raises(
            CommandError, match="Error: argument model_name: invalid choice: 'invalid_model'"
        ):
            call_command("owasp_update_leaders", "invalid_model")

        assert not mock_em.objects.filter.called

    def test_find_best_user_match_empty_name(self):
        """Test find_best_user_match returns None for empty member name."""
        cmd = TestOwaspUpdateLeaders._create_command()
        assert cmd.find_best_user_match(None, "email", [], 75) is None
        assert cmd.find_best_user_match("", "email", [], 75) is None

    def test_find_best_user_match_exact_variations(self):
        """Test exact matches by name and email."""
        cmd = TestOwaspUpdateLeaders._create_command()
        users = [
            {"id": 1, "login": "login_match", "name": "Wrong Name", "email": "wrong@email.com"},
            {"id": 2, "login": "wrong_login", "name": "Name Match", "email": "wrong@email.com"},
            {"id": 3, "login": "wrong_login2", "name": "Wrong Name", "email": "email@match.com"},
        ]

        user_index = cmd.build_user_index(users)

        match = cmd.find_best_user_match("Name Match", "other@email.com", user_index, 75)
        assert match == users[1]

        match = cmd.find_best_user_match("No Name Match", "email@match.com", user_index, 75)
        assert match == users[2]

    def test_find_best_user_match_fuzzy_variations(self):
        """Test fuzzy matches by name and email, and priority handling."""
        cmd = TestOwaspUpdateLeaders._create_command()
        users = [
            {"id": 1, "login": "fuzzy_login", "name": "Wrong", "email": "wrong@email.com"},
            {"id": 2, "login": "wrong", "name": "Fuzzy Name", "email": "wrong@email.com"},
            {"id": 3, "login": "wrong", "name": "Wrong", "email": "fuzzy@email.com"},
        ]

        user_index = cmd.build_user_index(users)

        match = cmd.find_best_user_match("fuzzy_login", None, user_index, 75)
        assert match == users[0]

        match = cmd.find_best_user_match("Fuzzy Name Delta", None, user_index, 75)
        assert match == users[1]

        match = cmd.find_best_user_match("Unrelated", "fuzzy_email@email.com", user_index, 75)
        assert match == users[2]

    def test_find_best_user_match_priority(self):
        """Test that login > name > email for equal scores."""
        cmd = TestOwaspUpdateLeaders._create_command()
        users = [
            {"id": 1, "login": "target", "name": "A", "email": "a@a.com"},
            {"id": 2, "login": "b", "name": "target", "email": "b@b.com"},
            {"id": 3, "login": "c", "name": "C", "email": "target"},
        ]

        match = cmd.find_best_user_match("target", "target", cmd.build_user_index(users), 0)
        assert match == users[0]

        match = cmd.find_best_user_match("target", "target", cmd.build_user_index(users[1:]), 0)
        assert match == users[1]

    def test_handle_invalid_model_direct(self):
        """Test handle with invalid model_name."""
        cmd = TestOwaspUpdateLeaders._create_command()
        cmd.stdout = io.StringIO()
        with patch(f"{COMMAND_PATH}.User"):
            cmd.handle(model_name="invalid", threshold=75)
        output = cmd.stdout.getvalue()
        assert "Invalid model name" in output

    def test_find_best_user_match_fuzzy_user_no_name(self):
        """Test fuzzy matching with user that has no name."""
        cmd = TestOwaspUpdateLeaders._create_command()
        users = [
            {"id": 1, "login": "some_long_login", "name": None, "email": "no@email.com"},
        ]
        match = cmd.find_best_user_match(
            "some_long_login_x", None, cmd.build_user_index(users), 75
        )
        assert match == users[0]

    def test_find_best_user_match_fuzzy_login_wins(self):
        """Test fuzzy matching where login score is the best."""
        cmd = TestOwaspUpdateLeaders._create_command()
        users = [
            {"id": 1, "login": "alice_smith", "name": "Different Person", "email": "x@x.com"},
        ]
        match = cmd.find_best_user_match("alice_smith_x", None, cmd.build_user_index(users), 50)
        assert match == users[0]

    def test_find_best_user_match_matches_brute_force(self):
        """Test indexed matching returns the same results as the brute-force scan."""
        cmd = TestOwaspUpdateLeaders._create_command()
        rng = random.Random(42)  # noqa: S311
        first_names = ["Ada", "Alan", "Barbara", "Donald", "Edsger", "Grace", "Linus", "Radia"]
        last_names = ["Dijkstra", "Hopper", "Knuth", "Liskov", "Lovelace", "Torvalds", "Turing"]
        users = []
        for i in range(150):
            first_name = rng.choice(first_names)
            last_name = rng.choice(last_names)
            users.append(
                {
                    "email": f"user{i}@example.com",
                    "id": i,
                    "login": f"{first_name.lower()}.{last_name.lower()}{i % 7}",
                    "name": f"{first_name} {last_name}",
                }
            )
        members = [
            (
                f"{rng.choice(first_names)} {rng.choice(last_names)}",
                f"user{rng.randrange(150)}@example.com",
            )
            for _ in range(40)
        ]
        members += [(user["login"], user["email"]) for user in users[::25]]
        members.append(("Nobody Here", "no@no.com"))

        user_index = cmd.build_user_index(users)
        for threshold in (75, 90):
            for member_name, member_email in members:
                assert cmd.find_best_user_match(
                    member_name, member_email, user_index, threshold
                ) == self._brute_force_match(member_name, member_email, users, threshold)

    @staticmethod
    def _brute_force_match(member_name, member_email, users_list, threshold):
        """Replicate the original exhaustive matching algorithm."""
        if not member_name:
            return None

        member_name_lower = member_name.lower()
        member_email_lower = (member_email or "").lower()

        exact_matches = []
        for user in users_list:
            user_login_lower = user["login"].lower()
            user_name_lower = (user["name"] or "").lower()
            user_email_lower = (user["email"] or "").lower()

            if user_login_lower == member_name_lower:
                exact_matches.append((user, 100, "login"))
            elif user_name_lower and user_name_lower == member_name_lower:
                exact_matches.append((user, 100, "name"))
            elif (
                member_email_lower and user_email_lower and user_email_lower == member_email_lower
            ):
                exact_matches.append((user, 100, "email"))

        if exact_matches:
            priority_order = {"login": 0, "name": 1, "email": 2}
            exact_matches.sort(key=lambda x: priority_order.get(x[2], 3))
            return exact_matches[0][0]

        fuzzy_matches = []
        for user in users_list:
            user_login_lower = user["login"].lower()
            user_name_lower = (user["name"] or "").lower()
            user_email_lower = (user["email"] or "").lower()

            login_score = fuzz.token_sort_ratio(member_name_lower, user_login_lower)
            name_score = (
                fuzz.token_sort_ratio(member_name_lower, user_name_lower) if user_name_lower else 0
            )
            email_score = (
                fuzz.token_sort_ratio(member_email_lower, user_email_lower)
                if member_email_lower and user_email_lower
                else 0
            )

            best_score = max(login_score, name_score, email_score)
            if best_score >= threshold:
                if login_score == best_score:
                    match_type = "login"
                elif name_score == best_score:
                    match_type = "name"
                else:
                    match_type = "email"
                fuzzy_matches.append((user, best_score, match_type))

        if fuzzy_matches:
            priority_order = {"login": 0, "name": 1, "email": 2}
            fuzzy_matches.sort(key=lambda x: (-x[1], priority_order.get(x[2], 3)))
            return fuzzy_matches[0][0]

        return None

    @staticmethod
    def _create_command():
        return Command()
