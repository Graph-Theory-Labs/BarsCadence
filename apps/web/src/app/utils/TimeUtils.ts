'use strict';

export class TimeUtils {

    private constructor() {

    }

    public static timeElapsed(dateString: string) : string {
        const date = new Date(dateString);
        const now = new Date();
        
        const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);
        const minutes = Math.floor(seconds / 60);
        const hours = Math.floor(minutes / 60);
        const days = Math.floor(hours / 24);
    
        if (days > 0) {
            return `${days} ${days === 1 ? 'day' : 'days'} ago`;
        }
        
        if (hours > 0) {
            return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
        }
        
        if (minutes > 0) {
            return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} ago`;
        }
        
        return "Just now";
    }

    /** Whole days until a date, counting a part day as a day: 0 once it has passed. */
    public static daysUntil(dateString: string, now: Date = new Date()) : number {
        return Math.max(0, Math.ceil((new Date(dateString).getTime() - now.getTime()) / (24 * 60 * 60 * 1000)));
    }

    /** When a date comes, from now: "today", "tomorrow" or "in 5 days". */
    public static timeUntil(dateString: string, now: Date = new Date()) : string {
        const days = TimeUtils.daysUntil(dateString, now);
        if (days <= 0) {
            return 'today';
        }
        return days === 1 ? 'tomorrow' : `in ${days} days`;
    }

}
