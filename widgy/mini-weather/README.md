# mini weather ("weather" by Kai), 3D icon version

`original.widgy` is the widget as exported from the phone: one large
"now" symbol and four daily symbols, all native Widgy weather symbols.

`weather-3d.widgy` replaces those five symbols with Web URL image layers
that ask the icon service for an icon from the full 45-icon set:

    https://cusyejearwlwbqeabspa.supabase.co/functions/v1/icon?offset=now&set=full
    ...offset=1d&set=full  (Widgy's +1d is today)  through  offset=4d&set=full

Which icon comes back is decided by `weather-widget/service/supabase/pick.ts`.
Every one of the 45 is reachable:

| Forecast | Day | Night |
|---|---|---|
| Clear | 1068 (1066 at 38 °C / 100 °F or more) | 1075 / 1093 |
| Mostly clear | 1073 | 1082 |
| Partly cloudy, under 60% cloud | 1069 / 1072 | 1081 |
| Partly cloudy, 60% cloud or more | 1107 | 1111 |
| Overcast | 1107 | 1112 |
| Fog | 1095 | 1106 |
| Drizzle | 1065 | 1077 |
| Light showers, or light rain under broken cloud | 1067 | 1079 |
| Heavy showers, or rain under broken cloud | 1063 | 1078 |
| Light rain, thick cloud (85%+) | 1096 | 1103 |
| Rain, thick cloud | 1090 | 1102 |
| Freezing rain or drizzle | 1092 | 1101 |
| Rain and snow in the same period | 1087 broken cloud, 1098 thick | same |
| Light snow / snow / heavy snow / snow showers | 1097 / 1091 / 1086 / 1064 or 1084 | same |
| Thunderstorm | 1070 broken cloud, 1100 thick | 1076, 1109 |
| Thunderstorm with hail | 1071 broken cloud, 1104 thick | 1080, 1110 |
| Dry with gusts of 60 km/h or more | 1085 / 1094 | same |
| Gusts of 120 km/h or more | 1088 / 1105 | same |

Pairs written "a / b" are the same artwork twice in the pack; the
service alternates them by odd and even day of the month. The daily
columns always use day icons, so the night icons appear only in the
"now" position.

The location is fixed in the service (Dallas by default; `lat` and `lon`
parameters override it), not taken from the phone.
