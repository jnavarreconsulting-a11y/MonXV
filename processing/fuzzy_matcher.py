from rapidfuzz import fuzz, process
from typing import List, Optional, Tuple

class RugbyFuzzyMatcher:
    """
    Utility to reconcile player and team names across different sources.
    Example: "Antoine Dupont" vs "A. Dupont"
    """
    
    def __init__(self, threshold: int = 90):
        self.threshold = threshold

    def normalize_name(self, name: str) -> str:
        """Simple normalization: lowercase and strip."""
        return name.lower().strip()

    def find_best_match(self, target: str, choices: List[str]) -> Optional[Tuple[str, float]]:
        """
        Finds the best match for a target string among a list of choices.
        Returns (best_match, score) or None if below threshold.
        """
        if not choices:
            return None
            
        normalized_target = self.normalize_name(target)
        normalized_choices = [self.normalize_name(c) for c in choices]
        
        # We use token_set_ratio which is good for name variations
        result = process.extractOne(
            normalized_target, 
            normalized_choices, 
            scorer=fuzz.token_set_ratio
        )
        
        if result and result[1] >= self.threshold:
            # Map back to original choice
            index = normalized_choices.index(result[0])
            return (choices[index], result[1])
            
        return None

    def match_player(self, name: str, dob: Optional[str], players_db: List[dict]) -> Optional[dict]:
        """
        Matches a player based on name and optionally Date of Birth.
        players_db is a list of dicts with 'name' and 'dob' keys.
        """
        # 1. Try exact match on name + DOB if available
        if dob:
            for p in players_db:
                if self.normalize_name(p['name']) == self.normalize_name(name) and p.get('dob') == dob:
                    return p

        # 2. Try fuzzy match on name
        player_names = [p['name'] for p in players_db]
        match = self.find_best_match(name, player_names)
        
        if match:
            matched_name, score = match
            # If we have DOB, verify it matches too (if both available)
            for p in players_db:
                if p['name'] == matched_name:
                    if dob and p.get('dob') and p['dob'] != dob:
                        continue # Significant mismatch in DOB, skip
                    return p
                    
        return None
