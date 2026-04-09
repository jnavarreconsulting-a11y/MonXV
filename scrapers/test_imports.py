import os
import sys

# Current file location (monxv/scrapers)
file_dir = os.path.dirname(os.path.abspath(__file__))
print(f"File dir: {file_dir}")

# Add necessary paths
root_dir = os.path.abspath(os.path.join(file_dir, "../../"))
scrapers_dir = os.path.abspath(os.path.join(file_dir, "scrapers"))

sys.path.append(root_dir)
sys.path.append(scrapers_dir)

print(f"sys.path: {sys.path}")

try:
    from scrapers.items import PlayerItem
    print("Import scrapers.items: SUCCESS")
except ImportError as e:
    print(f"Import scrapers.items: FAILED ({e})")

try:
    from scrapers.spiders.itsrugby_spider import ItsRugbySpider
    print("Import scrapers.spiders.itsrugby_spider: SUCCESS")
except ImportError as e:
    print(f"Import scrapers.spiders.itsrugby_spider: FAILED ({e})")
