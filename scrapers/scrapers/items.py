import scrapy

class CareerItem(scrapy.Item):
    season = scrapy.Field()
    club = scrapy.Field()
    competition = scrapy.Field()
    matches = scrapy.Field()
    tries = scrapy.Field()

class PlayerItem(scrapy.Item):
    source = scrapy.Field()
    url = scrapy.Field()
    name = scrapy.Field()
    first_name = scrapy.Field()
    last_name = scrapy.Field()
    dob = scrapy.Field()
    height = scrapy.Field()
    weight = scrapy.Field()
    position = scrapy.Field()
    career = scrapy.Field() # List of CareerItem
