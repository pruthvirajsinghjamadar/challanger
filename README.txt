Creator Wars Google Sheets database template

Create a Google spreadsheet named "Creator Wars Database".
Create these tabs with EXACT names and header rows:

Users:
username | display_name | channel_name | channel_url
pruthvi | Pruthvi | Your channel | https://youtube.com/@yourchannel
shravani | Shravani | Your channel | https://youtube.com/@yourchannel

Submissions:
id | username | date | video_url | video_title | note | status | created_at

Statistics:
id | username | date | subscribers | total_views | video_count | created_at

Corrections:
id | submission_id | requested_by | reason | status | created_at

Audit_Log:
id | username | action | detail | created_at

Keep the spreadsheet private. Share it only with the Google service-account email as Editor.
The API writes rows to the tabs. Do not rename tabs or change the header order.
