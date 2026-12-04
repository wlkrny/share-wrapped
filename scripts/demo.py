"""Create a wholly fictional Instagram-style export."""
from datetime import datetime, timedelta, timezone
from pathlib import Path
from random import Random
import json
from zipfile import ZipFile, ZIP_DEFLATED

rng = Random(39275)
root = Path(__file__).resolve().parents[1]
people = [
    ('Mika Nova', ['Mika Nova'], 108),
    ('The Moon Club', ['Arlo Orbit', 'June Comet', 'Pip Atlas'], 75),
    ('Remy Finch', ['Remy Finch'], 46),
    ('Snack Satellite', ['Nori Vale', 'Kit Echo'], 34),
    ('June Comet', ['June Comet'], 37),
]
content = [
    ('food', 'Recipe for midnight ramen', 'fictional_ramen_lab'),
    ('food', 'Tiny restaurant for a long lunch', 'fictional_snack_club'),
    ('animals', 'A kitten attempts zero gravity', 'fictional_orbit_cat'),
    ('games', 'Minecraft but the moon is cheese', 'fictional_pixel_bay'),
    ('humor', 'A prank for people who hate pranks', 'fictional_silly_studio'),
    ('travel', 'Travel diary from a tiny seaside hotel', 'fictional_trip_log'),
    ('work', 'The group project deadline is tomorrow', 'fictional_campus'),
    ('music', 'Concert in a cardboard spaceship', 'fictional_music_lab'),
    ('odd', 'The little things stay with you', 'fictional_quiet_pixels'),
]
with ZipFile(root/'docs/demo.zip', 'w', ZIP_DEFLATED) as zipped:
    sequence=0
    for i, (title, members, count) in enumerate(people):
        messages=[]
        thread=f'inbox/fictional_{i}'
        for j in range(count):
            sequence+=1
            if sequence==12:
                at=datetime(2026,6,23,4,41,tzinfo=timezone.utc)
            else:
                m=rng.choices(range(1,13),weights=[4,5,6,6,8,17,8,9,7,8,9,10])[0]
                h=rng.choices(range(24),weights=[5,4,3,2,1,0,1,2,3,4,5,9,8,5,6,6,8,9,10,12,15,18,12,8])[0]
                at=datetime(2026,m,rng.randint(1,28),h,rng.randrange(60),tzinfo=timezone.utc)
            _, caption, author=rng.choices(content,weights=[19,15,13,8,15,8,4,6,12])[0]
            code=f'FictionalDemo{sequence:04d}'
            form=rng.choices(['reel','threads','p'],weights=[55,33,12])[0]
            link=f'https://www.threads.com/@{author}/post/{code}' if form=='threads' else f'https://www.instagram.com/{form}/{code}/'
            messages.append(dict(sender_name='Riley Example',timestamp_ms=int(at.timestamp()*1000),share=dict(link=link,share_text=caption,original_content_owner=author)))
            if j % 9 == 0:
                messages.append(dict(sender_name=members[0],timestamp_ms=int((at+timedelta(minutes=1)).timestamp()*1000),share=dict(link=link,share_text=caption)))
        payload=dict(title=title,thread_path=thread,participants=[dict(name=name) for name in ['Riley Example',*members]],messages=messages)
        zipped.writestr(f'everything/your_instagram_activity/messages/{thread}/message_1.json',json.dumps(payload))
