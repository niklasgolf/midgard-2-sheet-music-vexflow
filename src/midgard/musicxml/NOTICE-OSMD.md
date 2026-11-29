# Notice — OpenSheetMusicDisplay study material

Portions of the midGard MusicXML importer (rational timing, measure-cursor
handling for notes / chords / grace / backup / forward) were **studied** from
OpenSheetMusicDisplay 3.0.0 source under:

`reference-osmd/opensheetmusicdisplay-develop/`

OSMD is licensed under the **BSD 3-Clause License** (Copyright 2019 PhonicScore
and contributors). See that tree’s `LICENSE` file.

midGard does **not** runtime-import OSMD. Algorithms were re-implemented for the
midGard intermediate representation. Where logic closely follows OSMD, file
headers note the correspondence.

Redistribution of adapted algorithm descriptions in this project retains the
BSD-3-Clause requirement to keep copyright and conditions visible; this NOTICE
file helps satisfy that obligation.
