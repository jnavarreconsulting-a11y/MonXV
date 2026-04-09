import os
import sys
import logging
from scrapy.crawler import CrawlerProcess
from scrapy.utils.project import get_project_settings

# Configure logging for the script itself
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Add necessary paths for imports to work
file_dir = os.path.dirname(os.path.abspath(__file__))
root_dir = os.path.abspath(os.path.join(file_dir, "../../"))
scrapers_dir = os.path.abspath(os.path.join(file_dir, "scrapers"))

sys.path.append(root_dir)
sys.path.append(scrapers_dir)

# Set Scrapy settings module environment variable
os.environ['SCRAPY_SETTINGS_MODULE'] = 'scrapers.settings'

from scrapers.spiders.itsrugby_spider import ItsRugbySpider

def run_top14():
    logger.info("Initializing Top 14 crawl...")
    # Ensure we are in the right directory for Scrapy to find settings
    os.chdir(file_dir)
    
    settings = get_project_settings()
    settings.set('CONCURRENT_REQUESTS', 32)
    settings.set('DOWNLOAD_DELAY', 0.5)
    
    process = CrawlerProcess(settings)
    
    top14_url = "https://itsrugby.fr/competitions/top-14/"
    logger.info(f"Targeting competition: {top14_url}")
    
    process.crawl(ItsRugbySpider, url=top14_url, callback="parse_competition")
    logger.info("Starting Scrapy engine...")
    process.start()

if __name__ == "__main__":
    run_top14()
