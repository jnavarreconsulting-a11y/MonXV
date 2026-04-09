import json
import re
import scrapy
from scrapy_playwright.page import PageMethod
from typing import Iterable
from scrapers.items import PlayerItem, CareerItem

class ItsRugbySpider(scrapy.Spider):
    name = "itsrugby"
    allowed_domains = ["itsrugby.fr", "itsrugby.co.uk"]
    
    custom_settings = {
        "PLAYWRIGHT_ABORT_REQUEST": lambda req: any(
            keyword in req.url for keyword in ["google-analytics", "doubleclick", "facebook", "tiktok", "hotjar", "clarity"]
        )
    }

    def __init__(self, url=None, callback=None, *args, **kwargs):
        super(ItsRugbySpider, self).__init__(*args, **kwargs)
        self.start_url = url
        self.callback_name = callback

    def start_requests(self) -> Iterable[scrapy.Request]:
        url = self.start_url or "https://www.itsrugby.fr/joueur-26151.html"
        callback = getattr(self, self.callback_name) if self.callback_name else self.parse_player
        
        if "/competitions/" in url and not self.callback_name:
            callback = self.parse_competition
        elif "/team/" in url and not self.callback_name:
            callback = self.parse_team
        elif "/equipes/" in url and not self.callback_name:
            callback = self.parse_team

        self.logger.info(f"Starting crawl for {url} with callback {callback.__name__}")
        
        yield scrapy.Request(
            url,
            meta={
                "playwright": True,
                "playwright_page_methods": [
                    PageMethod("wait_for_selector", "body"),
                ],
            },
            callback=callback
        )

    def parse_competition(self, response):
        team_links = response.xpath("//table//a[contains(@href, '/team/') or contains(@href, '/equipes/')]/@href").getall()
        if not team_links:
            team_links = response.xpath("//a[contains(@href, '/equipes/') or contains(@href, '/team/')]/@href").getall()

        for link in set(team_links):
            yield response.follow(link, meta={"playwright": True}, callback=self.parse_team)

    def parse_team(self, response):
        player_links = response.xpath("//table[@id='player-table']//th[@scope='row']/a/@href").getall()
        if not player_links:
            player_links = response.xpath("//table[contains(@class, 'effectif')]//a[contains(@href, '/joueur-')]/@href").getall()
        if not player_links:
            player_links = response.xpath("//a[contains(@href, '/joueur-')]/@href").getall()
            
        for link in set(player_links):
            yield response.follow(
                link,
                meta={
                    "playwright": True,
                    "playwright_page_methods": [
                        PageMethod("wait_for_selector", "body"),
                    ],
                },
                callback=self.parse_player
            )

    def parse_player(self, response):
        self.logger.info(f"Parsing player page: {response.url}")
        
        name = response.xpath("//h1/text()").get()
        if name:
            name = name.strip()

        dob = response.xpath("//span[contains(text(), 'Né le')]/following-sibling::text()").get()
        height = response.xpath("//span[contains(text(), 'Taille')]/following-sibling::text()").get()
        weight = response.xpath("//span[contains(text(), 'Poids')]/following-sibling::text()").get()
        position = response.xpath("//span[contains(text(), 'Poste')]/following-sibling::text()").get()

        career = []
        
        # 1. Extraction from JSON object get_player_seasons_in_detail
        scripts = response.xpath("//script/text()").getall()
        json_data = None
        for script in scripts:
            if "get_player_seasons_in_detail" in script:
                # Match the full object until the last semicolon in the block
                match = re.search(r"get_player_seasons_in_detail\s*=\s*(\{.*?\});", script, re.DOTALL)
                if not match:
                    # Fallback without semicolon
                    match = re.search(r"get_player_seasons_in_detail\s*=\s*(\{.*\})", script, re.DOTALL)
                
                if match:
                    try:
                        json_str = match.group(1).strip()
                        # Cleanup common JS artifacts if any
                        data_obj = json.loads(json_str)
                        json_data = data_obj.get("seasons", [])
                        break
                    except Exception as e:
                        self.logger.error(f"Error parsing JSON career: {e}")
                        continue
        
        if json_data:
            self.logger.info(f"Extracted {len(json_data)} seasons for {name}")
            for entry in json_data:
                # Map fields from JSON
                season = entry.get("season_year_beg")
                club = entry.get("team_name")
                comp = entry.get("season_name_comp") or ""
                matches = entry.get("num_game") or "0"
                tries = entry.get("num_try") or "0"
                
                if season and club:
                    career.append(CareerItem(
                        season=str(season),
                        club=str(club),
                        competition=str(comp),
                        matches=str(matches),
                        tries=str(tries)
                    ))
        
        # 2. Fallback to Transfers table
        if not career:
            transfer_rows = response.xpath("//section[@id='career-container']//table/tbody/tr")
            for row in transfer_rows:
                season = row.xpath("./td[1]/text()").get()
                club = row.xpath("./td[3]//text()").get()
                if season and club:
                    career.append(CareerItem(
                        season=season.strip(),
                        club=club.strip(),
                        competition="Transfer",
                        matches="0",
                        tries="0"
                    ))

        # 3. Fallback to Legacy layout
        if not career:
            rows = response.xpath("//table[contains(@class, 'tableau_carriere')]/tr[position()>1]")
            for row in rows:
                season = row.xpath("./td[1]/text()").get()
                club = row.xpath("./td[2]//text()").get()
                comp = row.xpath("./td[3]//text()").get()
                matches = row.xpath("./td[4]/text()").get()
                tries = row.xpath("./td[7]/text()").get()
                
                if season and club:
                    career.append(CareerItem(
                        season=season.strip() if season else "",
                        club=club.strip() if club else "",
                        competition=comp.strip() if comp else "",
                        matches=matches.strip() if matches else "0",
                        tries=tries.strip() if tries else "0"
                    ))

        yield PlayerItem(
            source="itsrugby",
            url=response.url,
            name=name,
            dob=dob.strip() if dob else None,
            height=height.strip() if height else None,
            weight=weight.strip() if weight else None,
            position=position.strip() if position else None,
            career=career
        )
